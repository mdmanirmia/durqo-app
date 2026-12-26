// Dec 25, 2026: "New listing" alert to buyers when a listing is approved
// ("kono akta list approve hole all buyer der kache email chole jabe listing
// er important bishoi and listing view korar"). Same responsive shell as
// the seller share-guide email. Always carries an unsubscribe link.

import { esc } from "@/lib/listing-action-email";
import { shortDescription } from "@/lib/listing-share-guide-email";

export interface AlertListing {
  title: string;
  category: string | null;
  overview: string | null;
  price: number | null;
  revenue?: number | null;
  profit?: number | null;
  ageYears?: number | null;
  monetization?: string | null;
  traffic?: { label: string; value: number } | null;
  verifiedSeller?: boolean;
  listingUrl: string;
}

export interface NewListingAlertEmail {
  buyerName: string;
  title: string;
  category: string | null;
  overview: string | null;
  price: number | null;
  revenue?: number | null; // monthly, USD
  profit?: number | null; // monthly, USD
  ageYears?: number | null;
  monetization?: string | null;
  traffic?: { label: string; value: number } | null;
  verifiedSeller?: boolean;
  listingUrl: string;
  unsubscribeUrl: string;
}

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const NAVY = "#0B1324", NAVY2 = "#16233F", GREEN = "#10B981", GREEN_D = "#047857", MINT = "#34D399";
const INK = "#0F172A", BODY = "#334155", MUTED = "#64748B", LINE = "#E2E8F0", SOFT = "#F8FAFC";
const money = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

function firstName(name: string) {
  const parts = (name || "there").trim().split(/\s+/);
  return parts.length > 1 && /^(md\.?|mohammad|mohammed|muhammad|mohd\.?)$/i.test(parts[0]) ? parts[1] : parts[0];
}

const shortTitle = (t: string) => (t.length > 60 ? `${t.slice(0, 57).replace(/\s+\S*$/, "")}…` : t);

// Dec 25, 2026 (owner's Motion Invest example: "🚀 7 New Sites Listed -
// Ranging From $630 - $3,870"): name the thing and the price right in the
// subject.
export function newListingAlertSubject(a: { title: string; price: number | null }) {
  return `🚀 New Listing: ${shortTitle(a.title)}${a.price != null ? ` - Asking ${money(a.price)}` : ""}`;
}

function facts(a: AlertListing) {
  const cells: { label: string; value: string; color?: string }[] = [];
  if (a.price != null) cells.push({ label: "Asking price", value: money(a.price), color: NAVY });
  if (a.revenue && a.revenue > 0) {
    cells.push({ label: "Revenue / mo", value: money(a.revenue) });
    if (a.profit != null && a.profit > 0) cells.push({ label: "Profit / mo", value: money(a.profit), color: GREEN_D });
  } else {
    cells.push({ label: "Revenue", value: "Pre-revenue" });
  }
  if (a.category) cells.push({ label: "Category", value: a.category });
  const w = Math.floor(100 / cells.length);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-radius:16px;background:${SOFT}"><tr>
    ${cells
      .map(
        (c, i) => `<td class="fc" valign="top" width="${w}%" style="padding:14px 14px;${i ? `border-left:1px solid ${LINE};` : ""}">
        <div style="font-size:10px;line-height:14px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${MUTED};white-space:nowrap">${c.label}</div>
        <div style="margin-top:5px;font-size:16px;line-height:21px;font-weight:700;color:${c.color ?? INK};white-space:nowrap">${esc(c.value)}</div>
      </td>`
      )
      .join("")}
  </tr></table>`;
}

// Small editorial label (no pill): green dot, JUST LISTED, then the category.
function justListed(category: string | null | undefined) {
  return `<table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td valign="middle" style="padding-right:8px"><div style="width:7px;height:7px;border-radius:7px;background:${GREEN};font-size:0;line-height:0">&nbsp;</div></td>
    <td valign="middle" style="font-size:11px;line-height:14px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:${GREEN_D}">Just listed</td>
    ${category ? `<td valign="middle" style="padding:0 10px"><div style="width:1px;height:12px;background:#CBD5E1;font-size:0;line-height:0">&nbsp;</div></td>
    <td valign="middle" style="font-size:11px;line-height:14px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:${MUTED}">${esc(category)}</td>` : ""}
  </tr></table>`;
}

function trustRow() {
  const t = (icon: string, text: string) => `<td class="tr" valign="top" width="33%" style="padding:0 6px;text-align:center">
      <div style="font-size:20px;line-height:22px">${icon}</div>
      <div style="margin-top:6px;font-size:12px;line-height:17px;font-weight:600;color:${BODY}">${text}</div>
    </td>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
    ${t("&#9989;", "Reviewed by Durqo before going live")}
    ${t("&#128274;", "Your payment is held until you approve")}
    ${t("&#128273;", "Assets handed over in the Transfer Room")}
  </tr></table>`;
}

export function renderNewListingAlertEmail(a: NewListingAlertEmail) {
  const desc = shortDescription(a.overview ?? "");
  const preheader = desc ? desc.slice(0, 140) : `A new ${a.category ?? "business"} is for sale on Durqo.`;
  return `<!doctype html>
<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/><meta charset="utf-8"/>
<style>
  @media only screen and (max-width:520px){
    .outer{padding:14px 6px !important}
    .px{padding-left:18px !important;padding-right:18px !important}
    .hx{padding:24px 18px 24px !important}
    .ht{font-size:21px !important;line-height:28px !important}
    .fc{display:block !important;width:100% !important;box-sizing:border-box !important;border-left:0 !important;border-top:1px solid ${LINE} !important}
    .fc:first-child{border-top:0 !important}
  }
</style></head>
<body style="margin:0;padding:0;background:#EEF2F7;font-family:${FONT}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF2F7">
<tr><td class="outer" align="center" style="padding:28px 12px">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">
    <tr><td style="padding:0 6px 14px;font-size:22px;font-weight:800;letter-spacing:-.02em;color:${NAVY}">durqo<span style="color:${GREEN}">.</span>
      <span style="font-size:12px;font-weight:600;color:${MUTED};letter-spacing:0;margin-left:6px">New listing</span></td></tr>
    <tr><td style="background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 10px 30px -18px rgba(11,19,36,.35)">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td class="hx" bgcolor="${NAVY}" style="background:${NAVY};background-image:radial-gradient(circle at 100% 0%,rgba(16,185,129,.28) 0%,rgba(16,185,129,0) 55%),linear-gradient(135deg,${NAVY} 0%,${NAVY2} 100%);padding:30px 32px 30px">
          <div class="ht" style="font-size:24px;line-height:31px;font-weight:800;color:#ffffff;letter-spacing:-.01em;text-wrap:balance;">${esc(a.title)}</div>
          ${a.verifiedSeller ? `<div style="margin-top:12px;font-size:13px;font-weight:700;color:${MINT}">&#10003; Verified seller</div>` : ""}
        </td></tr>
        <tr><td class="px" style="padding:26px 32px 0">
          <div style="margin:0 0 18px">${justListed(a.category)}</div>
          <p style="margin:0 0 10px;font-size:16px;line-height:24px;font-weight:600;color:${INK}">Hi ${esc(firstName(a.buyerName))},</p>
          <p style="margin:0;font-size:15px;line-height:24px;color:${BODY};text-align:justify;text-justify:inter-word;">A new business just went live on Durqo. Here are the key details.</p>
        </td></tr>
        <tr><td class="px" style="padding:20px 32px 0">${facts(a)}</td></tr>
        ${
          desc
            ? `<tr><td class="px" style="padding:22px 32px 0">
          <div style="font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:${MUTED};margin-bottom:10px">About this business</div>
          <p style="margin:0;font-size:15px;line-height:24px;color:${BODY};text-align:justify;text-justify:inter-word">${esc(desc)}</p>
        </td></tr>`
            : ""
        }
        <tr><td class="px" align="center" style="padding:28px 32px 6px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="${GREEN}" style="border-radius:12px;background:${GREEN}">
            <a href="${a.listingUrl}" style="display:block;padding:15px 24px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px">View full listing &rarr;</a>
          </td></tr></table>
          <div style="margin-top:10px;font-size:13px;line-height:19px;color:${MUTED}">See the numbers, proof and assets, and message the seller directly.</div>
        </td></tr>
        <tr><td class="px" style="padding:24px 32px 0"><div style="border-top:1px solid #EEF2F7"></div></td></tr>
        <tr><td class="px" style="padding:20px 26px 26px">${trustRow()}</td></tr>
      </table>
    </td></tr>
    <tr><td style="padding:18px 10px;text-align:center;font-size:12px;line-height:19px;color:#94A3B8">
      You're receiving this because you're subscribed to Durqo new-listing emails.<br/>
      <a href="https://www.durqo.com/buy" style="color:#64748B;text-decoration:underline">Browse the marketplace</a> &middot; <a href="https://www.durqo.com/dashboard/buyer/account#alert-preferences" style="color:#64748B;text-decoration:underline">Choose which businesses you get</a> &middot; <a href="${a.unsubscribeUrl}" style="color:#64748B;text-decoration:underline">Unsubscribe</a><br/>
      <div style="margin-top:10px;text-align:center;color:#A0AEC0"><strong style="color:#64748B">Durqo Marketplace Inc.</strong><br/>40A Rutledge Crescent, St. John's, NL A1A 3J6, Canada</div>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}


// Several listings approved the same day: one email, one card each.
export function newListingsDigestSubject(listings: { price: number | null }[]) {
  const prices = listings.map((l) => l.price).filter((p): p is number => p != null);
  const range = prices.length ? (Math.min(...prices) === Math.max(...prices) ? ` - ${money(prices[0])}` : ` - Ranging From ${money(Math.min(...prices))} - ${money(Math.max(...prices))}`) : "";
  return `🚀 ${listings.length} New Businesses Listed${range}`;
}

function digestCard(l: AlertListing) {
  const desc = shortDescription(l.overview ?? "");
  const short = desc && desc.length > 200 ? `${desc.slice(0, 197).replace(/\s+\S*$/, "")}…` : desc;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-radius:16px;background:#ffffff">
    <tr><td style="padding:20px 20px 18px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr><td valign="middle">${justListed(l.category)}</td>${l.verifiedSeller ? `<td valign="middle" style="padding-left:12px;font-size:12px;font-weight:700;color:${GREEN_D}">&#10003; Verified seller</td>` : ""}</tr></table>
      <div style="margin-top:10px;font-size:19px;line-height:25px;font-weight:800;color:${NAVY};text-wrap:balance;">${esc(l.title)}</div>
      <div style="margin-top:14px">${facts({ ...l, category: null })}</div>
      ${short ? `<p style="margin:14px 0 0;font-size:14px;line-height:22px;color:${BODY};text-align:justify;text-justify:inter-word">${esc(short)}</p>` : ""}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px"><tr><td align="center" bgcolor="${GREEN}" style="border-radius:11px;background:${GREEN}">
        <a href="${l.listingUrl}" style="display:block;padding:13px 20px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:11px">View listing &rarr;</a>
      </td></tr></table>
    </td></tr>
  </table>`;
}

export function renderNewListingsDigestEmail(buyerName: string, listings: AlertListing[], unsubscribeUrl: string) {
  const preheader = listings.map((l) => l.title).join(" · ").slice(0, 140);
  return `<!doctype html>
<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/><meta charset="utf-8"/>
<style>
  @media only screen and (max-width:520px){
    .outer{padding:14px 6px !important}
    .px{padding-left:18px !important;padding-right:18px !important}
    .hx{padding:24px 18px 24px !important}
    .ht{font-size:21px !important;line-height:28px !important}
    .fc{display:block !important;width:100% !important;box-sizing:border-box !important;border-left:0 !important;border-top:1px solid ${LINE} !important}
    .fc:first-child{border-top:0 !important}
  }
</style></head>
<body style="margin:0;padding:0;background:#EEF2F7;font-family:${FONT}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF2F7">
<tr><td class="outer" align="center" style="padding:28px 12px">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">
    <tr><td style="padding:0 6px 14px;font-size:22px;font-weight:800;letter-spacing:-.02em;color:${NAVY}">durqo<span style="color:${GREEN}">.</span>
      <span style="font-size:12px;font-weight:600;color:${MUTED};letter-spacing:0;margin-left:6px">New listings</span></td></tr>
    <tr><td style="background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 10px 30px -18px rgba(11,19,36,.35)">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td class="hx" bgcolor="${NAVY}" style="background:${NAVY};background-image:radial-gradient(circle at 100% 0%,rgba(16,185,129,.28) 0%,rgba(16,185,129,0) 55%),linear-gradient(135deg,${NAVY} 0%,${NAVY2} 100%);padding:30px 32px 30px">
          <div class="ht" style="font-size:24px;line-height:31px;font-weight:800;color:#ffffff;letter-spacing:-.01em;text-wrap:balance;">${listings.length} new businesses <span style="color:${MINT}">are for sale on Durqo</span></div>
        </td></tr>
        <tr><td class="px" style="padding:26px 32px 0">
          <p style="margin:0 0 10px;font-size:16px;line-height:24px;font-weight:600;color:${INK}">Hi ${esc(firstName(buyerName))},</p>
          <p style="margin:0;font-size:15px;line-height:24px;color:${BODY};text-align:justify;text-justify:inter-word;">These went live on Durqo today. Each one was reviewed by our team first.</p>
        </td></tr>
        ${listings.map((l) => `<tr><td class="px" style="padding:18px 32px 0">${digestCard(l)}</td></tr>`).join("")}
        <tr><td class="px" style="padding:26px 32px 0"><div style="border-top:1px solid #EEF2F7"></div></td></tr>
        <tr><td class="px" style="padding:20px 26px 26px">${trustRow()}</td></tr>
      </table>
    </td></tr>
    <tr><td style="padding:18px 10px;text-align:center;font-size:12px;line-height:19px;color:#94A3B8">
      You're receiving this because you're subscribed to Durqo new-listing emails.<br/>
      <a href="https://www.durqo.com/buy" style="color:#64748B;text-decoration:underline">Browse the marketplace</a> &middot; <a href="https://www.durqo.com/dashboard/buyer/account#alert-preferences" style="color:#64748B;text-decoration:underline">Choose which businesses you get</a> &middot; <a href="${unsubscribeUrl}" style="color:#64748B;text-decoration:underline">Unsubscribe</a><br/>
      <div style="margin-top:10px;text-align:center;color:#A0AEC0"><strong style="color:#64748B">Durqo Marketplace Inc.</strong><br/>40A Rutledge Crescent, St. John's, NL A1A 3J6, Canada</div>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}
