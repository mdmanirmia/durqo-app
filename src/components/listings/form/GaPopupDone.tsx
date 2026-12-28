"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

export const GA_POPUP_MESSAGE = "durqo-ga-connect";

export default function GaPopupDone() {
  const params = useSearchParams();
  const ok = params.get("ga_connected") === "1";
  const error = params.get("ga_error");
  useEffect(() => {
    try {
      window.opener?.postMessage({ type: GA_POPUP_MESSAGE, ok, error }, window.location.origin);
    } catch {
      // the form window was closed; nothing to tell
    }
    const t = setTimeout(() => window.close(), 600);
    return () => clearTimeout(t);
  }, [ok, error]);
  return (
    <div className="mx-auto max-w-md px-6 py-16 text-center text-sm text-ink-soft">
      {ok ? "Google Analytics is connected. You can close this window." : `${error ?? "Google Analytics wasn't connected."} You can close this window and try again.`}
    </div>
  );
}
