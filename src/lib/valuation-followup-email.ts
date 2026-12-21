// Dec 21, 2026: follow-up email about 2 days after a Free Valuation (see
// src/lib/valuation-followups.ts). Same branded card style as the other
// Durqo emails (shell() from listing-action-email.ts).

import { esc, shell } from "@/lib/listing-action-email";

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
  return `Your business could sell for ${usd(a.low)} - ${usd(a.high)}`;
}

function firstName(name: string) {
  const parts = (name || "there").trim().split(/\s+/);
  return parts.length > 1 && /^(md\.?|mohammad|mohammed|muhammad|mohd\.?)$/i.test(parts[0]) ? parts[1] : parts[0];
}

function step(n: number, title: string, text: string) {
  return `<tr>
      <td valign="top" style="width:34px;padding:8px 0">
        <span style="display:inline-block;width:24px;height:24px;border-radius:999px;background:#0B1324;color:#ffffff;font-size:12px;font-weight:800;line-height:24px;text-align:center">${n}</span>
      </td>
      <td valign="top" style="padding:8px 0">
        <div style="font-size:14px;line-height:20px;font-weight:700;color:#0F172A">${esc(title)}</div>
        <div style="font-size:13px;line-height:20px;color:#475569">${esc(text)}</div>
      </td>
    </tr>`;
}

export function renderValuationFollowupEmail(a: ValuationFollowupEmail) {
  const link = `${a.listUrl}${a.listUrl.includes("?") ? "&" : "?"}utm_source=email&utm_medium=followup&utm_campaign=valuation_2d`;
  const body = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="background:#0B1324;padding:26px 28px">
          <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:#D1FAE5;color:#047857;font-size:12px;font-weight:700">Your free valuation</span>
          <div style="margin-top:14px;font-size:13px;line-height:18px;color:#CBD5E1">Estimated value of your business (${esc(a.categoryName)})</div>
          <div style="margin-top:4px;font-size:30px;line-height:36px;font-weight:800;color:#34D399;letter-spacing:-.01em">${usd(a.low)} - ${usd(a.high)}</div>
        </td></tr>
        <tr><td style="padding:24px 28px 4px">
          <p style="margin:0 0 12px;font-size:15px;line-height:23px;color:#0F172A">Hi ${esc(firstName(a.name))},</p>
          <p style="margin:0;font-size:14px;line-height:22px;color:#334155">Thanks for getting a free valuation on Durqo. If you're thinking about selling, you can list your business for free today. Buyers on Durqo can pay in Bangladeshi Taka or US dollars, and you only pay a fee once it sells.</p>
        </td></tr>
        <tr><td style="padding:18px 28px 0">
          <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B;margin-bottom:4px">How selling on Durqo works</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            ${step(1, a.hasAccount ? "Add your listing" : "Create your free account", a.hasAccount ? "Add your business details, income and screenshots." : "Then add your business details, income and screenshots.")}
            ${step(2, "Our team reviews it", "Every listing is checked by hand before it goes live.")}
            ${step(3, "Sell safely", "The buyer's payment is held, and you're paid after they approve the transfer.")}
          </table>
        </td></tr>
        <tr><td align="center" style="padding:24px 28px 8px">
          <a href="${link}" style="display:inline-block;background:#10B981;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px">List your business for free</a>
        </td></tr>
        <tr><td style="padding:14px 28px 26px">
          <div style="border-top:1px solid #EEF2F7;padding-top:16px;font-size:13px;line-height:20px;color:#64748B">This estimate is a guide based on the numbers you entered, not an offer or a guaranteed price. Questions about selling? Just reply to this email or write to <a href="mailto:support@durqo.com" style="color:#047857;text-decoration:none">support@durqo.com</a>.</div>
        </td></tr>
      </table>`;

  return shell({
    tag: "Free valuation",
    body,
    footer: `You received this because you asked for a free valuation on Durqo. Durqo &middot; <a href="https://www.durqo.com" style="color:#94A3B8">durqo.com</a>`,
  });
}
