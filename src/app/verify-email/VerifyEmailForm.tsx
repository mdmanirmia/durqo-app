"use client";

// Dec 19, 2026: where the code in Durqo's verification emails is typed
// ("Or enter this code at durqo.com/verify-email"), and where the login
// page sends unverified accounts that have a code.

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Container from "@/components/ui/Container";
import VerifyCodeForm from "@/components/auth/VerifyCodeForm";
import { safeNextPath } from "@/lib/safe-redirect";

function Inner() {
  const params = useSearchParams();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [confirmed, setConfirmed] = useState(Boolean(params.get("email")));
  const next = safeNextPath(params.get("next"));

  return (
    <div className="w-full max-w-md rounded-xl border border-rule bg-paper-raised p-7 sm:p-8">
      <h1 className="mb-1 text-2xl">Verify your email</h1>
      <p className="mb-6 text-sm text-ink-soft">Type the code from the Durqo verification email to activate your account.</p>
      {confirmed ? (
        <VerifyCodeForm email={email} next={next} onEditEmail={() => setConfirmed(false)} autoFocus />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (email.trim()) setConfirmed(true);
          }}
          className="flex flex-col gap-3"
        >
          <label htmlFor="ve-email" className="text-sm font-semibold text-ink-soft">
            Email you signed up with
          </label>
          <input
            id="ve-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-md border border-rule-strong bg-paper px-3 py-2.5 text-sm text-ink focus:border-brand-strong focus:outline-none"
          />
          <button className="rounded-md bg-brand py-2.5 text-sm font-semibold text-white hover:bg-brand-hover">Continue</button>
        </form>
      )}
      <p className="mt-6 text-center text-sm text-ink-soft">
        No code? <Link href="/login" className="font-semibold text-brand-hover">Log in</Link> to get a new email.
      </p>
    </div>
  );
}

export default function VerifyEmailForm() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-paper-sunk py-16">
      <Container className="flex justify-center">
        <Suspense>
          <Inner />
        </Suspense>
      </Container>
    </main>
  );
}
