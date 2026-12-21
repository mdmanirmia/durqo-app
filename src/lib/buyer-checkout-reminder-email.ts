// Dec 21, 2026: reminder email to a buyer who started a checkout but didn't
// pay (see src/lib/buyer-checkout-reminders.ts). Built from the shared
// email kit (src/lib/email-kit.ts) inside the usual Durqo shell().

import { shell } from "@/lib/listing-action-email";
import {
  businessCard,
  button,
  featureRows,
  greeting,
  helpFooter,
  hero,
  label,
  para,
  section,
  stepper,
  supportLink,
  textLink,
  tip,
  usd,
} from "@/lib/email-kit";

export type BuyerReminderKind = "1h" | "24h";

export interface BuyerCheckoutReminderEmail {
  kind: BuyerReminderKind;
  buyerName: string;
  listingTitle: string;
  listingUrl: string;
  priceUsd: number;
  // Show the "Paying from Bangladesh? Choose Pay in BDT" tip.
  bangladeshTip: boolean;
}

export function buyerReminderSubject(a: BuyerCheckoutReminderEmail) {
  return a.kind === "1h"
    ? `Your purchase of ${a.listingTitle} is almost complete`
    : `${a.listingTitle} is still available, ready when you are`;
}

export function renderBuyerReminderEmail(a: BuyerCheckoutReminderEmail) {
  const link = `${a.listingUrl}?utm_source=email&utm_medium=reminder&utm_campaign=checkout_${a.kind}`;
  const first = a.kind === "1h";

  const body = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${hero({
          pill: first ? "Almost there" : "Still available",
          pillBg: "#FEF3C7",
          pillFg: "#92400E",
          title: first ? "You're one step away from owning this business" : "The business you chose is still waiting for you",
        })}
        ${section(
          greeting(a.buyerName) +
            para(
              first
                ? "You started buying this business on Durqo, but the payment wasn't completed. Everything is saved, so finishing only takes a moment, and you can choose any payment method again."
                : "Yesterday you started buying this business on Durqo, but the payment wasn't completed. It's still for sale right now, so you can pick up exactly where you left off whenever you're ready.",
              true
            ),
          "26px 32px 0"
        )}
        ${section(
          stepper([
            { label: "Business chosen", state: "done" },
            { label: "Checkout started", state: "done" },
            { label: "Payment", state: "current" },
          ])
        )}
        ${section(businessCard({ title: a.listingTitle, price: usd(a.priceUsd), pill: "Available" }))}
        ${section(
          label("Your money is protected") +
            featureRows([
              { icon: "&#128274;", title: "Payment held safely", text: "Your payment is held and is not sent straight to the seller." },
              { icon: "&#128269;", title: "7-day inspection", text: "You get 7 days to check every asset before anything is final." },
              { icon: "&#129309;", title: "You approve, then the seller is paid", text: "The seller is paid only after you approve the transfer." },
            ]),
          "24px 32px 0"
        )}
        ${
          a.bangladeshTip
            ? section(
                tip(
                  "<strong>Paying from Bangladesh?</strong> Choose <strong>Pay in BDT</strong> to pay with bKash, Nagad, Rocket, a local card or your bank. Many Bangladeshi cards are declined for international USD card payments."
                ),
                "20px 32px 0"
              )
            : ""
        }
        ${button(link, "Complete your purchase")}
        ${textLink(link, "Have a question first? Chat with the seller on the listing")}
        ${helpFooter(`Did the payment fail, or is something unclear? Just reply to this email or write to ${supportLink}, and we'll help you finish your purchase.`)}
      </table>`;

  return shell({
    tag: "Your checkout",
    body,
    footer: `You received this because you started a checkout on Durqo. Durqo &middot; <a href="https://www.durqo.com" style="color:#94A3B8">durqo.com</a>`,
  });
}
