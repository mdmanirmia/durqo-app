"use client";

// Dec 5, 2026 ("forgot password er option o thaka uchit login page e karon
// onek somoi onekei password vule gete pare"): sends a Supabase password
// reset email. The "Reset password" email template in the Supabase dashboard
// links to /auth/callback?token_hash=...&type=recovery&next=/reset-password,
// which signs the person in and lands them on /reset-password to choose a
// new password. The token_hash link works in any browser or mail app; the
// redirectTo below is only the fallback for Supabase's default template.

import { useRef, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { KeyRound, MailCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import Container from "@/components/ui/Container";
import TurnstileWidget, { captchaRequired, type TurnstileHandle } from "@/components/TurnstileWidget";

function ForgotPasswordInner() {
  const params = useSearchParams();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [error, setError] = useState<string | null>(() =>
    params.get("expired") === "1" ? "That reset link is invalid or has expired. Enter your email to get a new one." : null
  );
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileHandle>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (captchaRequired && !captchaToken) {
      setError("Please complete the verification check below.");
      return;
    }
    const supabase = createClient();
    if (!supabase) {
      setError("Backend isn't connected yet. This is a preview build.");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/reset-password")}`,
      captchaToken: captchaToken ?? undefined,
    });
    turnstileRef.current?.reset();
    setCaptchaToken(null);
    setLoading(false);
    if (error) {
      setError(error.message);
      return;
    }
    setSent(true);
  }

  const fieldCls = "rounded-md border border-rule-strong bg-paper px-3 py-2.5 text-sm text-ink focus:border-brand-strong focus:outline-none";

  if (sent) {
    return (
      <div className="w-full max-w-md rounded-xl border border-rule bg-paper-raised p-7 sm:p-8">
        <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-full bg-brand/10 text-brand">
          <MailCheck size={22} />
        </span>
        <h1 className="mb-1 text-2xl">Check your email</h1>
        <p className="mb-6 text-sm text-ink-soft">
          If an account exists for <span className="font-semibold text-ink">{email.trim()}</span>, we&rsquo;ve sent a link to reset your password.
          The link works once. If you don&rsquo;t see it in a few minutes, check your Spam or Promotions folder.
        </p>
        <p className="text-center text-sm text-ink-soft">
          <button type="button" onClick={() => setSent(false)} className="font-semibold text-brand-hover">
            Use a different email
          </button>
          {" · "}
          <Link href="/login" className="font-semibold text-brand-hover">Back to log in</Link>
        </p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md rounded-xl border border-rule bg-paper-raised p-7 sm:p-8">
      <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-full bg-brand/10 text-brand">
        <KeyRound size={22} />
      </span>
      <h1 className="mb-1 text-2xl">Forgot your password?</h1>
      <p className="mb-7 text-sm text-ink-soft">Enter the email you signed up with and we&rsquo;ll send you a link to set a new password.</p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label className="text-sm font-semibold text-ink-soft" htmlFor="email">Email</label>
          <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={fieldCls} />
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <TurnstileWidget ref={turnstileRef} onToken={setCaptchaToken} />
        <button
          disabled={loading || (captchaRequired && !captchaToken)}
          className="rounded-md bg-brand py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
        >
          {loading ? "Sending…" : "Send reset link"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-ink-soft">
        Remembered it? <Link href="/login" className="font-semibold text-brand-hover">Log in</Link>
      </p>
    </div>
  );
}

export default function ForgotPasswordForm() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-paper-sunk py-16">
      <Container className="flex justify-center">
        <Suspense fallback={null}>
          <ForgotPasswordInner />
        </Suspense>
      </Container>
    </main>
  );
}
