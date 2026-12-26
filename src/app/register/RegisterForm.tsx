"use client";

// Split out of register/page.tsx (Sep 8, 2026 technical-SEO pass, Section
// 15): page.tsx needs to be a Server Component to export a server-rendered
// noindex robots tag. Same form, same logic — only the file changed.
import { useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { safeNextPath } from "@/lib/safe-redirect";
import Container from "@/components/ui/Container";
import { notifySellerAccountCreated } from "./actions";
import { trackSignUp } from "@/lib/analytics";
import TurnstileWidget, { captchaRequired, type TurnstileHandle } from "@/components/TurnstileWidget";
import { COUNTRIES } from "@/lib/countries";
import { checkEmail } from "@/lib/email-check";
import VerifyCodeForm from "@/components/auth/VerifyCodeForm";
import { MARKETING_CONSENT_LABEL } from "@/lib/marketing-consent";

function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();

  const [role, setRole] = useState<"buyer" | "seller">(params.get("as") === "seller" ? "seller" : "buyer");
  const [step, setStep] = useState<"form" | "sent">("form");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [country, setCountry] = useState("");
  // Step 1 (CASL), Dec 26, 2026: marketing emails only with a yes. Unticked by default.
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailTaken, setEmailTaken] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // Dec 15, 2026: problem with the typed email (incomplete domain, or a
  // likely typo such as "gmaill.com" with a suggested fix). `keptEmail` is an
  // address the visitor chose to keep despite a typo warning.
  const [emailIssue, setEmailIssue] = useState<{ message: string; suggestion?: string } | null>(null);
  const [keptEmail, setKeptEmail] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);

  // 2026-09-23 bot-signup cleanup (see TurnstileWidget.tsx) — no-op when
  // NEXT_PUBLIC_TURNSTILE_SITE_KEY isn't configured.
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileHandle>(null);
  // Oct 26, 2026 fix: Supabase's captcha protection (Cloudflare Turnstile)
  // applies to resend() too, not just signUp(). The "Resend the link"
  // button used to send no token, so every resend was rejected with
  // "captcha protection: request disallowed" and the seller could never
  // get a fresh confirmation link (and so never reached /auth/callback,
  // where the admin "new seller" email is sent). Turnstile tokens are
  // single-use, so the "check your email" step renders its own widget.
  const [resendToken, setResendToken] = useState<string | null>(null);
  const resendTurnstileRef = useRef<TurnstileHandle>(null);

  // 2026-09-19 (listing-page login gate): carries a visitor back to
  // whatever they were trying to view (e.g. a gated listing) once they've
  // registered, instead of dropping them on their role dashboard. Threaded
  // into emailRedirectTo so it survives the email round-trip too (picked
  // back up by /auth/callback's own `next` param).
  const next = safeNextPath(params.get("next"));
  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : "/login";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEmailTaken(false);
    // Dec 15, 2026: stop addresses that can never receive the verification
    // link (e.g. "name@mail", "name@gmaill.com") before creating the account.
    const check = checkEmail(email);
    if (!check.ok) {
      if (check.reason === "format") {
        setEmailIssue({ message: check.message });
        return;
      }
      if (keptEmail !== email.trim()) {
        setEmailIssue({ message: check.message, suggestion: check.suggestion });
        return;
      }
    }
    setEmailIssue(null);
    if (captchaRequired && !captchaToken) {
      setError("Please complete the verification check below.");
      return;
    }
    const supabase = createClient();
    if (!supabase) {
      setError("Backend isn't connected yet. This is a preview build; once Supabase is set up, this form will create a real account.");
      return;
    }
    setLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, role, country, marketing_consent: marketingConsent },
        emailRedirectTo: `${window.location.origin}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}`,
        captchaToken: captchaToken ?? undefined,
      },
    });
    turnstileRef.current?.reset();
    setCaptchaToken(null);
    setLoading(false);
    if (error) { setError(error.message); return; }

    // Dec 5, 2026 ("keu email verify kore account korle and tar account jodi
    // amara delete nah kore dei ... take red colore e message dibe jei ei
    // email e account ache"): when the email already belongs to a verified
    // account, Supabase does not return an error (so nobody can probe which
    // emails are registered). It returns a placeholder user with an empty
    // identities list and sends no email. Previously the form still showed
    // "Check your email" and fired the welcome email. Now it stops here and
    // shows a red notice with a link to log in. An account the admin deleted
    // is removed from Supabase Auth entirely, so that email can register again.
    if (data.user && (data.user.identities?.length ?? 0) === 0) {
      setEmailTaken(true);
      return;
    }

    // An existing account that never verified gets a fresh confirmation link
    // from Supabase (the "Check your email" step below), but it is not a new
    // account, so it does not get the welcome email again. Supabase returns
    // the original created_at for those.
    const createdAt = data.user?.created_at ? Date.parse(data.user.created_at) : Date.now();
    const isNewAccount = Date.now() - createdAt < 5 * 60 * 1000;
    if (!isNewAccount) {
      setStep("sent");
      return;
    }

    trackSignUp(role);

    // Admin + welcome notification for a brand-new seller account — separate
    // from Supabase's own confirmation-link email (see register/actions.ts).
    // Buyer signups don't get this; only sellers, per how it was scoped.
    if (role === "seller") {
      notifySellerAccountCreated(fullName, email);
    }

    // If email confirmation is off in the Supabase project, signUp already
    // returns a live session — skip straight to the dashboard. Otherwise a
    // confirmation link was emailed; clicking it lands on /auth/callback,
    // which finishes sign-in and redirects to the dashboard.
    if (data.session) {
      router.push(next || (role === "seller" ? "/dashboard/seller" : "/dashboard/buyer"));
      return;
    }
    setStep("sent");
  }

  async function handleResend() {
    setError(null);
    setNotice(null);
    const supabase = createClient();
    if (!supabase) return;
    // Sep 21, 2026 fix ("admin notification not received" bug): this call
    // used to omit emailRedirectTo entirely, so a *resent* confirmation link
    // fell back to Supabase's project-wide Site URL instead of our own
    // /auth/callback — meaning /auth/callback/route.ts (which fires the
    // admin "new seller verified" email, among other things) never ran for
    // anyone who had to click "Resend the link" to get in. Must match the
    // original signUp() call's emailRedirectTo above exactly.
    if (captchaRequired && !resendToken) {
      setError("Please complete the security check, then click resend.");
      return;
    }
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}`,
        captchaToken: resendToken ?? undefined,
      },
    });
    resendTurnstileRef.current?.reset();
    setResendToken(null);
    if (error) { setError(error.message); return; }
    setNotice("Sent again, check your inbox.");
  }

  const fieldCls = "rounded-md border border-rule-strong bg-paper px-3 py-2.5 text-sm text-ink focus:border-brand-strong focus:outline-none";

  if (step === "sent") {
    return (
      <div className="w-full max-w-md rounded-xl border border-rule bg-paper-raised p-7 sm:p-8">
        <h1 className="mb-1 text-2xl">Check your email</h1>
        <p className="mb-5 text-sm text-ink-soft sm:text-justify">
          {/* Dec 19, 2026: the address is shown in the code box below; keeping
              it out of this sentence avoids wide word gaps on phones. */}
          We sent you a verification email. Enter the code from it below, or click the button in the email, and you&rsquo;ll be signed in automatically.
        </p>
        {/* Dec 19, 2026: type the code here, no need to switch apps or browsers. */}
        <div className="mb-6">
          <VerifyCodeForm email={email} next={next || (role === "seller" ? "/dashboard/seller" : "/dashboard/buyer")} onEditEmail={() => setStep("form")} autoFocus />
        </div>
        {/* Dec 15, 2026: several signups never found the link; Gmail often files it under Spam or Promotions. */}
        <div className="mb-6 rounded-lg border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100">
          <p className="font-semibold">Can&rsquo;t find the email?</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 sm:text-justify">
            <li>Check your <span className="font-semibold">Spam</span> or <span className="font-semibold">Promotions</span> folder. It comes from Durqo.</li>
            <li>It can take a minute or two to arrive.</li>
            <li>Make sure <span className="font-semibold">{email}</span> is spelled correctly. If not, <button type="button" onClick={() => setStep("form")} className="font-semibold underline">go back and fix it</button>.</li>
          </ul>
        </div>
        {notice && <p className="mb-4 text-sm text-brand-hover">{notice}</p>}
        {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}
        <div className="mb-4 flex justify-center">
          <TurnstileWidget ref={resendTurnstileRef} onToken={setResendToken} />
        </div>
        <p className="text-center text-sm text-ink-soft">
          Didn&rsquo;t get it?{" "}
          <button
            type="button"
            onClick={handleResend}
            disabled={captchaRequired && !resendToken}
            className="font-semibold text-brand-hover disabled:opacity-50"
          >
            Resend the email
          </button>
        </p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md rounded-xl border border-rule bg-paper-raised p-7 sm:p-8">
      <h1 className="mb-1 text-center text-2xl">Create your account</h1>
      <p className="mb-6 text-center text-sm text-ink-soft">Join Durqo to buy and sell digital businesses.</p>

      <div className="mb-6">
        <p className="mono mb-2 text-xs uppercase tracking-wide text-ink-faint">I want to</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setRole("buyer")}
            className={`rounded-md border px-3 py-2.5 text-sm font-semibold transition ${
              role === "buyer" ? "border-brand-strong bg-brand-soft text-brand-strong" : "border-rule-strong text-ink-soft hover:border-brand-strong"
            }`}
          >
            Buy a business
          </button>
          <button
            type="button"
            onClick={() => setRole("seller")}
            className={`rounded-md border px-3 py-2.5 text-sm font-semibold transition ${
              role === "seller" ? "border-brand-strong bg-brand-soft text-brand-strong" : "border-rule-strong text-ink-soft hover:border-brand-strong"
            }`}
          >
            Sell a business
          </button>
        </div>
        <p className="mt-2 text-xs text-ink-faint">You can browse and buy listings either way. This just sets your default dashboard.</p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-semibold text-ink-soft" htmlFor="name">Full name</label>
          <input id="name" required value={fullName} onChange={(e) => setFullName(e.target.value)} className={fieldCls} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-semibold text-ink-soft" htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => { setEmail(e.target.value); setEmailTaken(false); setEmailIssue(null); }}
            aria-invalid={emailIssue ? true : undefined}
            aria-describedby={emailIssue ? "email-issue" : undefined}
            className={`${fieldCls} ${emailIssue ? "!border-danger" : ""}`}
          />
          {emailIssue && (
            <div id="email-issue" role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2.5 text-sm text-danger">
              <p className="font-semibold">{emailIssue.message}</p>
              {emailIssue.suggestion ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => { setEmail(emailIssue.suggestion!); setEmailIssue(null); }}
                    className="rounded-md bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
                  >
                    Use {emailIssue.suggestion}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setKeptEmail(email.trim()); setEmailIssue(null); }}
                    className="rounded-md border border-rule-strong bg-paper-raised px-3 py-1.5 text-xs font-semibold text-ink-soft hover:text-ink"
                  >
                    No, my email is correct
                  </button>
                </div>
              ) : (
                <p className="mt-1 text-xs text-ink-soft">We send a verification link to this address, so it must be complete and correct.</p>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-semibold text-ink-soft" htmlFor="password">Password</label>
          <input id="password" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={fieldCls} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-semibold text-ink-soft" htmlFor="country">Country</label>
          <select id="country" required value={country} onChange={(e) => setCountry(e.target.value)} className={fieldCls}>
            <option value="" disabled>Select a country</option>
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-start gap-2.5 text-sm text-ink-soft">
          <input
            type="checkbox"
            checked={marketingConsent}
            onChange={(e) => setMarketingConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-brand-strong"
          />
          <span>{MARKETING_CONSENT_LABEL}</span>
        </label>
        <TurnstileWidget ref={turnstileRef} onToken={setCaptchaToken} />
        {emailTaken && (
          <div role="alert" className="rounded-md border border-danger bg-danger-soft px-3.5 py-3 text-sm text-danger">
            <p className="font-semibold">An account with this email already exists.</p>
            <p className="mt-1">
              Please{" "}
              <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold underline underline-offset-2">
                log in
              </Link>{" "}
              instead, or sign up with a different email address.
            </p>
            <p className="mt-1">
              Forgot your password?{" "}
              <Link href={`/forgot-password?email=${encodeURIComponent(email)}`} className="font-semibold underline underline-offset-2">
                Reset it here
              </Link>
              .
            </p>
          </div>
        )}
        {error && <p className="text-sm text-danger">{error}</p>}
        <button
          disabled={loading || (captchaRequired && !captchaToken)}
          className="rounded-md bg-brand py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
        >
          {loading ? "Creating account…" : "Create account"}
        </button>
      </form>

      <p className="mt-4 text-center text-sm text-ink-soft">
        Already have an account?{" "}
        <Link href={loginHref} className="font-semibold text-brand-hover">Log in</Link>
      </p>
    </div>
  );
}

export default function RegisterFormPage() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-paper-sunk py-16">
      <Container className="flex justify-center">
        <Suspense fallback={null}>
          <RegisterForm />
        </Suspense>
      </Container>
    </main>
  );
}
