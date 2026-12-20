"use client";

// Split out of login/page.tsx (Sep 8, 2026 technical-SEO pass, Section 15):
// this page needs a server-rendered noindex,nofollow robots tag, which
// requires page.tsx to be a Server Component. The interactive form (and
// every bit of its logic) is unchanged — only the file it lives in.
import { useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { safeNextPath } from "@/lib/safe-redirect";
import Container from "@/components/ui/Container";
import TurnstileWidget, { captchaRequired, type TurnstileHandle } from "@/components/TurnstileWidget";

const CALLBACK_ERRORS: Record<string, string> = {
  backend_not_connected: "Backend isn't connected yet. This is a preview build.",
  confirmation_failed: "That verification link is invalid or has expired. Try registering again, or resend the email.",
  account_deactivated: "Your account has been deactivated. Contact support if you think this is a mistake.",
};

// Supabase's own signInWithPassword() error for an unconfirmed account
// literally reads "Email not confirmed" — replaced here with wording that
// matches the rest of the app's "verify" language (not "confirm") and tells
// the person what to actually do about it, rather than surfacing Supabase's
// raw internal message verbatim.
const EMAIL_NOT_VERIFIED_MESSAGE = "Verify your email to activate and log in to your account. A verification link has been sent to your email.";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // Seeded from the ?error= redirect param (set by /auth/callback on a failed
  // confirmation), not re-derived after mount — handleSubmit owns `error`
  // from here on, same as any other form-validation state.
  const [error, setError] = useState<string | null>(() => {
    const code = params.get("error");
    return code ? (CALLBACK_ERRORS[code] ?? "Something went wrong. Please try again.") : null;
  });
  // Tracks whether the *current* error is the unverified-email case, so the
  // "Resend the link" action only shows up for that specific error — not for
  // a wrong password or a deactivated account.
  const [showResend, setShowResend] = useState(false);
  const [resending, setResending] = useState(false);
  // Nov 3, 2026: /auth/callback sends ?verified=1 when the email was
  // verified but the link opened in another browser/app, so no session.
  const [notice, setNotice] = useState<string | null>(() =>
    params.get("verified") === "1" ? "Your email is verified. Log in to continue." : null
  );
  const [loading, setLoading] = useState(false);

  // 2026-09-23 bot-signup cleanup (see TurnstileWidget.tsx): Supabase's
  // "Enable CAPTCHA protection" toggle covers sign-in as well as sign-up —
  // there's no way to scope it to signup alone — so the same widget has to
  // sit on this form too, or every login would start failing the moment
  // that toggle is turned on in the Supabase dashboard. No-op when
  // NEXT_PUBLIC_TURNSTILE_SITE_KEY isn't configured.
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileHandle>(null);

  // 2026-09-19 (listing-page login gate): carries a visitor back to
  // whatever they were trying to view — e.g. a gated listing — instead of
  // their role dashboard, once they log in. Re-validated here even though
  // GatedContent only ever generates safe values, since this is a plain
  // URL param anyone could edit.
  const next = safeNextPath(params.get("next"));
  const registerHref = next ? `/register?next=${encodeURIComponent(next)}` : "/register";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setShowResend(false);
    if (captchaRequired && !captchaToken) {
      setError("Please complete the verification check below.");
      return;
    }
    const supabase = createClient();
    if (!supabase) {
      setError("Backend isn't connected yet. This is a preview build; once Supabase is set up, this form will log you in for real.");
      return;
    }
    setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: { captchaToken: captchaToken ?? undefined },
    });
    turnstileRef.current?.reset();
    setCaptchaToken(null);
    if (error) {
      setLoading(false);
      const isUnverified = error.message.toLowerCase().includes("not confirmed") || (error as { code?: string }).code === "email_not_confirmed";
      setError(isUnverified ? EMAIL_NOT_VERIFIED_MESSAGE : error.message);
      setShowResend(isUnverified);
      return;
    }

    // Deactivated accounts (admin "Block" — profiles.is_active) are also
    // caught on every subsequent request by proxy.ts, but checking right
    // here avoids a confusing flash of the dashboard before being bounced
    // back to /login. Same query also reads role, so a seller (or admin)
    // always lands on their own dashboard on login, not the buyer default —
    // profiles.role is set correctly from signup metadata as of migration
    // 023, so this is reliable for every account going forward.
    if (data.user) {
      const { data: profile } = await supabase.from("profiles").select("role, is_active").eq("id", data.user.id).single();
      if (profile && profile.is_active === false) {
        await supabase.auth.signOut();
        setLoading(false);
        setError(CALLBACK_ERRORS.account_deactivated);
        return;
      }
      setLoading(false);
      router.push(next || (profile?.role === "seller" ? "/dashboard/seller" : profile?.role === "admin" ? "/dashboard/admin" : "/dashboard/buyer"));
      return;
    }

    setLoading(false);
    router.push(next || "/dashboard/buyer");
  }

  // Mirrors the same resend call used on the register page's "Check your
  // email" screen — the login page just surfaces it once we already know
  // (from the "Email not confirmed" error above) that this account is stuck
  // waiting on that link.
  async function handleResend() {
    if (!email) {
      setNotice(null);
      setError("Enter your email above, then click resend.");
      return;
    }
    // Oct 26, 2026 fix: resend() is captcha-protected too (see
    // RegisterForm.tsx), so it needs the same Turnstile token as login.
    if (captchaRequired && !captchaToken) {
      setNotice(null);
      setError("Please complete the security check below, then click resend.");
      return;
    }
    setError(null);
    setNotice(null);
    setResending(true);
    const supabase = createClient();
    if (!supabase) {
      setResending(false);
      return;
    }
    // Sep 21, 2026 fix ("admin notification not received" bug): without
    // emailRedirectTo, a resent confirmation link falls back to Supabase's
    // project-wide Site URL instead of /auth/callback, so our own callback
    // route (and the admin "new seller verified" email it sends) never runs
    // for anyone who had to resend from here. Mirrors RegisterForm's fix.
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}`,
        captchaToken: captchaToken ?? undefined,
      },
    });
    // Turnstile tokens are single-use: get a fresh one for the next action.
    turnstileRef.current?.reset();
    setCaptchaToken(null);
    setResending(false);
    if (error) {
      setError(error.message);
      return;
    }
    setNotice("Sent again, check your inbox.");
  }

  const fieldCls = "rounded-md border border-rule-strong bg-paper px-3 py-2.5 text-sm text-ink focus:border-brand-strong focus:outline-none";

  return (
    <div className="w-full max-w-md rounded-xl border border-rule bg-paper-raised p-7 sm:p-8">
      <h1 className="mb-1 text-2xl">Log in</h1>
      <p className="mb-7 text-sm text-ink-soft">Welcome back to Durqo.</p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-semibold text-ink-soft" htmlFor="email">Email</label>
          <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={fieldCls} />
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label className="text-sm font-semibold text-ink-soft" htmlFor="password">Password</label>
            <Link
              href={email ? `/forgot-password?email=${encodeURIComponent(email)}` : "/forgot-password"}
              className="text-sm font-semibold text-brand-hover hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className={fieldCls} />
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        {showResend && (
          <p className="text-sm text-ink-soft">
            <button type="button" onClick={handleResend} disabled={resending} className="font-semibold text-brand-hover disabled:opacity-60">
              {resending ? "Resending…" : "Resend the link"}
            </button>
            {" · "}
            {/* Dec 19, 2026: verify by typing the code from the email. */}
            <Link href={`/verify-email?email=${encodeURIComponent(email)}${next ? `&next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-brand-hover">
              Enter the code
            </Link>
          </p>
        )}
        {notice && <p className="text-sm text-brand-hover">{notice}</p>}
        <TurnstileWidget ref={turnstileRef} onToken={setCaptchaToken} />
        <button
          disabled={loading || (captchaRequired && !captchaToken)}
          className="rounded-md bg-brand py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
        >
          {loading ? "Logging in…" : "Log in"}
        </button>
      </form>

      <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-ink-faint">
        <ShieldCheck size={12} className="text-brand" /> Your session is secured end to end
      </p>

      <p className="mt-4 text-center text-sm text-ink-soft">
        No account yet?{" "}
        <Link href={registerHref} className="font-semibold text-brand-hover">Register</Link>
      </p>
    </div>
  );
}

export default function LoginFormPage() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-paper-sunk py-16">
      <Container className="flex justify-center">
        <Suspense fallback={null}>
          <LoginForm />
        </Suspense>
      </Container>
    </main>
  );
}
