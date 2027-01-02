"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { confirmCertificateName } from "./actions";

export default function NameForm({ orderId, suggestion }: { orderId: string; suggestion: string }) {
  const [name, setName] = useState(suggestion);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="mt-4 space-y-3 text-left"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await confirmCertificateName(orderId, name);
          if (!r.ok) setError(r.error);
          else router.refresh();
        });
      }}
    >
      <label className="block text-sm font-semibold text-ink">
        Your full legal name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className="mt-1 w-full rounded-lg border border-rule-strong bg-paper px-3 py-2 text-sm font-normal text-ink" placeholder="As on your passport or national ID" />
      </label>
      <label className="flex items-start gap-2 text-sm text-ink-soft">
        <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-brand" />
        <span>This is my name exactly as on my government ID. I understand it can&rsquo;t be changed once the certificate is issued.</span>
      </label>
      {error && <p className="text-sm text-danger">{error}</p>}
      <button type="submit" disabled={!sure || pending} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50">
        {pending ? "Saving..." : "Confirm my name"}
      </button>
    </form>
  );
}
