import { ShieldCheck, Smartphone, Landmark, Rocket as RocketGlyph } from "lucide-react";
import { StripeIcon, BkashIcon } from "./icons/PaymentIcons";

// Payment options shown in the footer and (Dec 22, 2026) under the homepage
// hero. Plain module so both server and client components can import it.
export const PAYMENT_BADGES = [
  { icon: StripeIcon, label: "Stripe", iconClassName: "text-[#635BFF]" },
  { icon: ShieldCheck, label: "Escrow.com", iconClassName: "text-[#42C31D]" },
  { icon: Landmark, label: "Bank Transfer", iconClassName: "text-brand" },
  { icon: BkashIcon, label: "bKash", iconClassName: "text-[#E2136E]" },
  { icon: RocketGlyph, label: "Rocket", iconClassName: "text-[#7B1E3F]" },
  { icon: Smartphone, label: "Nagad", iconClassName: "text-[#ED1C24]" },
];
