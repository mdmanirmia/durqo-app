"use client";

// Dec 19, 2026 ("1 and 2 aksathe"): verify an account by typing the one-time
// code from the verification email, right here on Durqo. Unlike the link,
// the code works in whichever browser the person signed up in (including
// the Facebook / Instagram in-app browsers), so they never have to switch.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function VerifyCodeForm({
  email,
  next,
  onEditEmail,
  autoFocus,
}: {
  email: string;
  next?: string | null;
  onEditEmail?: () => void;
  autoFocus?: boolean;
}) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const token = code.replace(/\D/g, "");
    setError(null);
    if (!email) {
      setError("Enter your email address first.");
      return;
    }
    if (token.length < 6) {
      setError("Enter the full code from the email.");
      return;
    }
    const supabase = createClient();
    if (!supabase) return;
    setBusy(true);
    // "email" covers codes from the signup email and from Durqo's own
    // reminder / resend emails; "signup" is the older name for the first.
    let { error: err } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: "email" });
    if (err) ({ error: err } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: "signup" }));
    if (err) {
      setBusy(false);
      setError(
        /expired|invalid|not found/i.test(err.message)
          ? "That code is wrong or has expired. Check the newest email from Durqo, or send a new one."
          : err.message
      );
      return;
    }
    setDone(true);
    let dest = next || "/dashboard/buyer";
    if (!next) {
      const { data: auth } = await supabase.auth.getUser();
      if (auth.user) {
        const { data: profile } = await supabase.from("profiles").select("role").eq("id", auth.user.id).single();
        if (profile?.role === "seller") dest = "/dashboard/seller";
        else if (profile?.role === "admin") dest = "/dashboard/admin";
      }
    }
    router.replace(dest);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-brand/30 bg-brand-soft/40 p-4">
      <label htmlFor="verify-code" className="text-sm font-semibold text-ink">
        Enter the code from the email
      </label>
      <p className="mt-0.5 text-xs text-ink-soft">
        Sent to <span className="font-semibold text-ink">{email}</span>
        {onEditEmail && (
          <>
            {" · "}
            <button type="button" onClick={onEditEmail} className="font-semibold text-brand-hover underline">
              change
            </button>
          </>
        )}
      </p>
      <div className="mt-3 flex gap-2">
        <input
          id="verify-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus={autoFocus}
          placeholder="12345678"
          maxLength={10}
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/\D/g, "").slice(0, 10));
            setError(null);
          }}
          className="min-w-0 flex-1 rounded-lg border border-rule-strong bg-paper px-3 py-2.5 text-center font-mono text-xl font-semibold tracking-[0.25em] text-ink placeholder:text-ink-faint/50 focus:border-brand-strong focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || done}
          className="shrink-0 rounded-lg bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
        >
          {done ? "Verified" : busy ? "Checking…" : "Verify"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
      <p className="mt-2 text-xs text-ink-faint">Or just click the &ldquo;Verify&rdquo; button in the email.</p>
    </form>
  );
}
