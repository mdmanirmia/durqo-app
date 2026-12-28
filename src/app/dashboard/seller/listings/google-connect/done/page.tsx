import { Suspense } from "react";
import GaPopupDone from "@/components/listings/form/GaPopupDone";

// 28 Dec 2026: last page of "Connect Search Console / AdSense / AdMob" started
// in a small window; tells the page that opened it how it went, then closes.
export default function GoogleConnectDonePage() {
  return (
    <Suspense fallback={null}>
      <GaPopupDone source="google-extra" />
    </Suspense>
  );
}
