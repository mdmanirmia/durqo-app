import { Suspense } from "react";
import GaPopupDone from "@/components/listings/form/GaPopupDone";

// 28 Dec 2026: last page of the Google Analytics connect started from the
// Add New Business form. It tells the form (the window that opened it) how
// it went, then closes itself.
export default function GaConnectDonePage() {
  return (
    <Suspense fallback={null}>
      <GaPopupDone />
    </Suspense>
  );
}
