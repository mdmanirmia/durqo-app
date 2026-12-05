"use client";

// Dec 5, 2026: where a password reset link lands, via /auth/callback (which
// has already exchanged the link for a signed-in session). The person picks
// a new password here and goes straight to their dashboard. Without a
// session (link opened twice, expired, or the page visited directly) it
// points them back to /forgot-password for a fresh link.

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import Container from "@/components/ui/Container";

export default function ResetPasswordForm() {
  const router = useRouter();
  const [status, setStatus] = useState<"checking" | "ready" | "no-session">("checking");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    const lookup = supabase
      ? supabase.auth.getUser()
      : Promise.resolve({ data: { user: null } });
    lookup.then(({ data }) => {
      if (data.user) {
        setUserEmail(data.user.email ?? null);
        setStatus("ready");
      } else {
        setStatus("no-session");
      }
    });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Your new password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    const supabase = createClient();
    if (!supabase) return;
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setSaving(false);
      setError(
        error.message.toLowerCase().includes("different from the old")
          ? "Your new password must be different from your old one."
          : error.message
      );
      return;
    }
    const { data } = await supabase.auth.getUser();
    const { data: profile } = data.user
      ? await supabase.from("profiles").select("role").eq("id", data.user.id).single()
      : { data: null };
    const dashboard =
      profile?.role === "seller" ? "/dashboard/seller" : profile?.role === "admin" ? "/dashboard/admin" : "/dashboard/buyer";
    router.replace(dashboard);
    router.refresh();
  }

  const fieldCls = "w-full rounded-md border border-rule-strong bg-paper px-3 py-2.5 text-sm text-ink focus:border-brand-strong focus:outline-none";

  let body: React.ReactNode;
  if (status === "checking") {
    body = <p className="text-sm text-ink-soft">Checking your reset link…</p>;
  } else if (status === "no-session") {
    body = (
      <>
        <h1 className="mb-1 text-2xl">This link has expired</h1>
        <p className="mb-6 text-sm text-ink-soft">
          Password reset links work once and expire after a while. Request a new one and use the newest email.
        </p>
        <Link href="/forgot-password" className="block rounded-md bg-brand py-2.5 text-center text-sm font-semibold text-white hover:bg-brand-hover">
          Get a new reset link
        </Link>
      </>
    );
  } else {
    body = (
      <>
        <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-full bg-brand/10 text-brand">
          <KeyRound size={22} />
        </span>
        <h1 className="mb-1 text-2xl">Set a new password</h1>
        <p className="mb-7 text-sm text-ink-soft">
          {userEmail ? (
            <>For <span className="font-semibold text-ink">{userEmail}</span>. </>
          ) : null}
          Use at least 8 characters.
        </p>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-ink-soft" htmlFor="new-password">New password</label>
            <div className="relative">
              <input
                id="new-password"
                type={show ? "text" : "password"}
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${fieldCls} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-ink-faint hover:text-ink"
              >
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-semibold text-ink-soft" htmlFor="confirm-password">Confirm new password</label>
            <input
              id="confirm-password"
              type={show ? "text" : "password"}
              required
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className={fieldCls}
            />
          </div>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <button disabled={saving} className="rounded-md bg-brand py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60">
            {saving ? "Saving…" : "Save new password"}
          </button>
        </form>
      </>
    );
  }

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-paper-sunk py-16">
      <Container className="flex justify-center">
        <div className="w-full max-w-md rounded-xl border border-rule bg-paper-raised p-7 sm:p-8">{body}</div>
      </Container>
    </main>
  );
}
