"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

export const GA_POPUP_MESSAGE = "durqo-ga-connect";
export const YT_POPUP_MESSAGE = "durqo-yt-connect";

export default function GaPopupDone({ source = "ga" }: { source?: "ga" | "youtube" }) {
  const params = useSearchParams();
  const yt = source === "youtube";
  const ok = params.get(yt ? "yt_connected" : "ga_connected") === "1";
  const error = params.get(yt ? "yt_error" : "ga_error");
  const name = yt ? "YouTube" : "Google Analytics";
  useEffect(() => {
    try {
      window.opener?.postMessage({ type: yt ? YT_POPUP_MESSAGE : GA_POPUP_MESSAGE, ok, error }, window.location.origin);
    } catch {
      // the form window was closed; nothing to tell
    }
    const t = setTimeout(() => window.close(), 600);
    return () => clearTimeout(t);
  }, [ok, error, yt]);
  return (
    <div className="mx-auto max-w-md px-6 py-16 text-center text-sm text-ink-soft">
      {ok ? `${name} is connected. You can close this window.` : `${error ?? `${name} wasn't connected.`} You can close this window and try again.`}
    </div>
  );
}
