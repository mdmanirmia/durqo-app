// Dec 21, 2026: reminder email to a buyer who started a checkout but didn't
// pay (see src/lib/buyer-checkout-reminders.ts). Same branded card style as
// the other Durqo emails (shell() from listing-action-email.ts).

import { esc, shell } from "@/lib/listing-action-email";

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

const usd = (n: number) =>
  "$" + n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });

export function buyerReminderSubject(a: BuyerCheckoutReminderEmail) {
  return a.kind === "1h"
    ? `Your checkout for "${a.listingTitle}" isn't finished`
    : `Still interested in "${a.listingTitle}"?`;
}

function firstName(name: string) {
  // "Md Badsha Sordar" -> "Badsha": skip a leading Md/Mohammad-style prefix.
  const parts = (name || "there").trim().split(/\s+/);
  return parts.length > 1 && /^(md\.?|mohammad|mohammed|muhammad|mohd\.?)$/i.test(parts[0]) ? parts[1] : parts[0];
}

function check(text: string) {
  return `<tr>
      <td valign="top" style="width:28px;padding:7px 0">
        <span style="display:inline-block;width:20px;height:20px;border-radius:999px;background:#D1FAE5;color:#047857;font-size:12px;font-weight:800;line-height:20px;text-align:center">&#10003;</span>
      </td>
      <td valign="top" style="padding:7px 0;font-size:14px;line-height:21px;color:#0F172A;font-weight:600">${esc(text)}</td>
    </tr>`;
}

export function renderBuyerReminderEmail(a: BuyerCheckoutReminderEmail) {
  const headline =
    a.kind === "1h" ? "You're one step away from owning it" : "This business is still available";
  const intro =
    a.kind === "1h"
      ? "You started buying this business on Durqo, but the payment wasn't completed. Your checkout is easy to finish, and you can pick any payment method again."
      : "Yesterday you started buying this business on Durqo, but the payment wasn't completed. It's still for sale, so you can finish whenever you're ready.";
  const link = `${a.listingUrl}?utm_source=email&utm_medium=reminder&utm_campaign=checkout_${a.kind}`;

  const body = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="background:#0B1324;padding:26px 28px">
          <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:#FEF3C7;color:#92400E;font-size:12px;font-weight:700">Checkout not finished</span>
          <div style="margin-top:14px;font-size:22px;line-height:28px;font-weight:800;color:#ffffff;letter-spacing:-.01em">${headline}</div>
        </td></tr>
        <tr><td style="padding:24px 28px 4px">
          <p style="margin:0 0 12px;font-size:15px;line-height:23px;color:#0F172A">Hi ${esc(firstName(a.buyerName))},</p>
          <p style="margin:0;font-size:14px;line-height:22px;color:#334155">${intro}</p>
        </td></tr>
        <tr><td style="padding:18px 28px 0">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E2E8F0;background:#F8FAFC;border-radius:14px">
            <tr><td style="padding:16px 18px">
              <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B">Business</div>
              <div style="margin-top:4px;font-size:16px;line-height:22px;font-weight:800;color:#0B1324">${esc(a.listingTitle)}</div>
              <div style="margin-top:6px;font-size:20px;font-weight:800;color:#047857">${usd(a.priceUsd)}</div>
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:18px 28px 0">
          <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B;margin-bottom:4px">How your money is protected</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            ${check("Your payment is held, not sent straight to the seller")}
            ${check("You get a 7-day inspection to check every asset")}
            ${check("The seller is paid only after you approve the transfer")}
          </table>
        </td></tr>
        ${
          a.bangladeshTip
            ? `<tr><td style="padding:16px 28px 0">
          <div style="border:1px solid #A7F3D0;background:#ECFDF5;border-radius:12px;padding:14px 16px;font-size:14px;line-height:21px;color:#064E3B">
            <strong>Paying from Bangladesh?</strong> Choose <strong>Pay in BDT</strong> to pay with bKash, Nagad, Rocket, a local card or your bank. Many Bangladeshi cards are declined for international USD card payments.
          </div>
        </td></tr>`
            : ""
        }
        <tr><td align="center" style="padding:24px 28px 8px">
          <a href="${link}" style="display:inline-block;background:#10B981;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px">Complete your purchase</a>
        </td></tr>
        <tr><td align="center" style="padding:0 28px 22px">
          <a href="${link}" style="font-size:13px;font-weight:600;color:#047857;text-decoration:none">Have a question? Chat with the seller on the listing &rarr;</a>
        </td></tr>
        <tr><td style="padding:0 28px 26px">
          <div style="border-top:1px solid #EEF2F7;padding-top:16px;font-size:13px;line-height:20px;color:#64748B">Did the payment fail, or is something unclear? Just reply to this email or write to <a href="mailto:support@durqo.com" style="color:#047857;text-decoration:none">support@durqo.com</a> and we'll help you finish.</div>
        </td></tr>
      </table>`;

  return shell({
    tag: "Your checkout",
    body,
    footer: `You received this because you started a checkout on Durqo. Durqo &middot; <a href="https://www.durqo.com" style="color:#94A3B8">durqo.com</a>`,
  });
}
