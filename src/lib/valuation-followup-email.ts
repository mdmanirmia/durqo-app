// Dec 21, 2026: follow-up email about 2 days after a Free Valuation (see
// src/lib/valuation-followups.ts). Built from the shared email kit
// (src/lib/email-kit.ts) inside the usual Durqo shell().

import { shell } from "@/lib/listing-action-email";
import { button, esc, featureRows, greeting, helpFooter, hero, label, para, section, supportLink } from "@/lib/email-kit";

export interface ValuationFollowupEmail {
  name: string;
  categoryName: string;
  low: number;
  high: number;
  listUrl: string;
  hasAccount: boolean;
}

const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

export function valuationFollowupSubject(a: ValuationFollowupEmail) {
  return `Your business could be worth ${usd(a.low)} to ${usd(a.high)}. Here's what's next`;
}

export function renderValuationFollowupEmail(a: ValuationFollowupEmail) {
  const link = `${a.listUrl}${a.listUrl.includes("?") ? "&" : "?"}utm_source=email&utm_medium=followup&utm_campaign=valuation_2d`;
  const body = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${hero({
          pill: "Your free valuation",
          pillBg: "#D1FAE5",
          pillFg: "#047857",
          sub: `Estimated value &middot; ${esc(a.categoryName)}`,
          big: `${usd(a.low)} - ${usd(a.high)}`,
          title: "Ready to turn this into a sale?",
        })}
        ${section(
          greeting(a.name) +
            para(
              "Thanks for getting a free valuation on Durqo. If you're thinking about selling, you can list your business for free today and start reaching serious buyers."
            ) +
            para(
              "Buyers on Durqo can pay in Bangladeshi Taka or US dollars, and you only pay a fee once your business actually sells. There is nothing to pay to list.",
              true
            ),
          "26px 32px 0"
        )}
        ${section(
          label("How selling on Durqo works") +
            featureRows([
              {
                icon: "1",
                title: a.hasAccount ? "Add your listing" : "Create your free account",
                text: a.hasAccount
                  ? "Add your business details, income and screenshots."
                  : "Then add your business details, income and screenshots.",
              },
              { icon: "2", title: "Our team reviews it", text: "Every listing is checked by hand before it goes live." },
              { icon: "3", title: "Sell safely", text: "The buyer's payment is held, and you're paid after they approve the transfer." },
            ]),
          "24px 32px 0"
        )}
        ${button(link, "List your business for free")}
        ${helpFooter(`This estimate is a guide based on the numbers you entered, not an offer or a guaranteed price. Questions about selling? Just reply to this email or write to ${supportLink}.`)}
      </table>`;

  return shell({
    tag: "Free valuation",
    body,
    footer: `You received this because you asked for a free valuation on Durqo. Durqo &middot; <a href="https://www.durqo.com" style="color:#94A3B8">durqo.com</a>`,
  });
}
