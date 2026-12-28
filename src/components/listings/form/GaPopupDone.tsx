"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { GX_LABEL, GX_POPUP_MESSAGE, isGoogleExtraKind } from "@/lib/google-extra-connect";

export const GA_POPUP_MESSAGE = "durqo-ga-connect";
export const YT_POPUP_MESSAGE = "durqo-yt-connect";

export default function GaPopupDone({ source = "ga" }: { source?: "ga" | "youtube" | "google-extra" }) {
  const params = useSearchParams();
  const yt = source === "youtube";
  const gx = source === "google-extra";
  const kindParam = params.get("kind");
  const kind = isGoogleExtraKind(kindParam) ? kindParam : null;
  const ok = params.get(gx ? "gx_connected" : yt ? "yt_connected" : "ga_connected") === "1";
  const error = params.get(gx ? "gx_error" : yt ? "yt_error" : "ga_error");
  const name = gx ? (kind ? GX_LABEL[kind] : "Google") : yt ? "YouTube" : "Google Analytics";
  useEffect(() => {
    try {
      window.opener?.postMessage({ type: gx ? GX_POPUP_MESSAGE : yt ? YT_POPUP_MESSAGE : GA_POPUP_MESSAGE, ok, error, kind }, window.location.origin);
    } catch {
      // the form window was closed; nothing to tell
    }
    const t = setTimeout(() => window.close(), 600);
    return () => clearTimeout(t);
  }, [ok, error, yt, gx, kind]);
  return (
    <div className="mx-auto max-w-md px-6 py-16 text-center text-sm text-ink-soft">
      {ok ? `${name} is connected. You can close this window.` : `${error ?? `${name} wasn't connected.`} You can close this window and try again.`}
    </div>
  );
}
