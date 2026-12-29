"use client";

import { useState, useTransition } from "react";
import { askToConnect } from "@/app/dashboard/admin/verification-actions";
import { unwrapAction } from "@/lib/action-result";

// Step 7: one click emails the seller and records an open request on the listing.
export default function AskToConnectButton({ listingId, broken }: { listingId: string; broken: boolean }) {
  const [state, setState] = useState<"idle" | "sent" | "error">("idle");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  if (state === "sent") return <span className="text-xs font-semibold text-brand-strong">Email sent</span>;
  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            try {
              unwrapAction(await askToConnect(listingId));
              setState("sent");
            } catch (e) {
              setState("error");
              setMsg(e instanceof Error ? e.message : "Couldn't send.");
            }
          })
        }
        className="rounded-lg border border-rule-strong px-3 py-1.5 text-xs font-semibold text-ink hover:bg-paper-sunk disabled:opacity-60"
      >
        {pending ? "Sending…" : broken ? "Ask to reconnect" : "Ask to get verified"}
      </button>
      {state === "error" && <span className="mt-1 text-xs text-danger">{msg}</span>}
    </span>
  );
}
