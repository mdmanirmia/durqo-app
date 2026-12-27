"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { acceptDealInvite } from "@/lib/actions/deal-invites";

export default function InviteAccept({ token, signedIn }: { token: string; signedIn: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<{ text: string; needsId?: boolean } | null>(null);
  const next = `/deal/${token}`;
  if (!signedIn) {
    return (
      <div className="flex flex-col gap-2 sm:flex-row">
        <Link href={`/login?next=${encodeURIComponent(next)}`} className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-6 py-3.5 text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(16,185,129,0.6)] hover:bg-brand-hover">
          Log in to accept <ArrowRight size={16} />
        </Link>
        <Link href={`/register?next=${encodeURIComponent(next)}`} className="inline-flex items-center justify-center rounded-xl border border-rule bg-paper-raised px-6 py-3.5 text-sm font-semibold text-ink hover:border-brand">
          Create a free account
        </Link>
      </div>
    );
  }
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setErr(null);
            const r = await acceptDealInvite(token);
            if (r.ok) router.push(`/dashboard/deals/${r.roomId}`);
            else setErr({ text: r.error, needsId: r.needsId });
          })
        }
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-6 py-3.5 text-sm font-semibold text-white shadow-[0_8px_24px_-8px_rgba(16,185,129,0.6)] transition hover:bg-brand-hover disabled:opacity-60 sm:w-auto"
      >
        {pending ? "Starting the deal…" : "Accept and start the deal"} <ArrowRight size={16} />
      </button>
      {err && (
        <p className="mt-3 rounded-xl bg-danger-soft px-4 py-2.5 text-sm text-danger">
          {err.text}{" "}
          {err.needsId && (
            <Link href="/dashboard/seller/verification" className="font-semibold underline">
              Verify your ID
            </Link>
          )}
        </p>
      )}
    </div>
  );
}
