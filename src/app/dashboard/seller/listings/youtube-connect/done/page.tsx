import { Suspense } from "react";
import GaPopupDone from "@/components/listings/form/GaPopupDone";

// 28 Dec 2026: last page of "Connect YouTube" started from the Add New
// Business form; tells the form how it went, then closes itself.
export default function YouTubeConnectDonePage() {
  return (
    <Suspense fallback={null}>
      <GaPopupDone source="youtube" />
    </Suspense>
  );
}
