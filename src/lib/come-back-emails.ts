// Step 19 (Dec 26, 2026): "reasons to come back" emails. Same responsive
// shell and colours as the new-listing alert. Marketing emails: every one
// carries a one-click unsubscribe link and Durqo's postal address (CASL).

import { esc } from "@/lib/listing-action-email";
import { changeText, type ListingNumbers } from "@/lib/watch-alerts";

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const NAVY = "#0B1324", NAVY2 = "#16233F", GREEN = "#10B981", GREEN_D = "#047857", MINT = "#34D399";
const INK = "#0F172A", BODY = "#334155", MUTED = "#64748B", LINE = "#E2E8F0", SOFT = "#F8FAFC";
const SITE = "https://www.durqo.com";
const money = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
const JUSTIFY = "text-align:justify;text-justify:inter-word";

function firstName(name: string) {
  const parts = (name || "there").trim().split(/\s+/);
  return parts.length > 1 && /^(md\.?|mohammad|mohammed|muhammad|mohd\.?)$/i.test(parts[0]) ? parts[1] : parts[0];
}

function shell(o: { tag: string; preheader: string; hero: string; body: string; reason: string; unsubscribeUrl: string }) {
  return `<!doctype html>
<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/><meta charset="utf-8"/>
<style>
  @media only screen and (max-width:520px){
    .outer{padding:14px 6px !important}
    .px{padding-left:18px !important;padding-right:18px !important}
    .hx{padding:26px 18px !important}
    .ht{font-size:21px !important;line-height:28px !important}
    .st{display:block !important;width:100% !important;box-sizing:border-box !important;margin-bottom:8px !important}
  }
</style></head>
<body style="margin:0;padding:0;background:#EEF2F7;font-family:${FONT}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(o.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF2F7">
<tr><td class="outer" align="center" style="padding:28px 12px">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">
    <tr><td style="padding:0 6px 14px;font-size:22px;font-weight:800;letter-spacing:-.02em;color:${NAVY}">durqo<span style="color:${GREEN}">.</span>
      <span style="font-size:12px;font-weight:600;color:${MUTED};letter-spacing:0;margin-left:6px">${o.tag}</span></td></tr>
    <tr><td style="background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 10px 30px -18px rgba(11,19,36,.35)">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td class="hx" bgcolor="${NAVY}" style="background:${NAVY};background-image:radial-gradient(circle at 100% 0%,rgba(16,185,129,.28) 0%,rgba(16,185,129,0) 55%),linear-gradient(135deg,${NAVY} 0%,${NAVY2} 100%);padding:30px 32px">${o.hero}</td></tr>
        ${o.body}
      </table>
    </td></tr>
    <tr><td style="padding:18px 10px;text-align:center;font-size:12px;line-height:19px;color:#94A3B8">
      ${o.reason}<br/>
      <a href="${SITE}/buy" style="color:#64748B;text-decoration:underline">Browse the marketplace</a> &middot; <a href="${o.unsubscribeUrl}" style="color:#64748B;text-decoration:underline">Unsubscribe</a><br/>
      <div style="margin-top:10px;color:#A0AEC0"><strong style="color:#64748B">Durqo Marketplace Inc.</strong><br/>40A Rutledge Crescent, St. John's, NL A1A 3J6, Canada</div>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

const pill = (text: string, bg = "rgba(52,211,153,.16)", fg = MINT) =>
  `<span style="display:inline-block;padding:6px 13px;border-radius:999px;background:${bg};color:${fg};font-size:12px;font-weight:700;letter-spacing:.02em">${text}</span>`;

const row = (inner: string, pad = "24px 32px 0") => `<tr><td class="px" style="padding:${pad}">${inner}</td></tr>`;

function cta(href: string, text: string, note?: string) {
  return `<tr><td class="px" align="center" style="padding:26px 32px 6px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="${GREEN}" style="border-radius:12px;background:${GREEN}">
      <a href="${href}" style="display:block;padding:15px 24px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px">${text} &rarr;</a>
    </td></tr></table>
    ${note ? `<div style="margin-top:10px;font-size:13px;line-height:19px;color:${MUTED}">${note}</div>` : ""}
  </td></tr>`;
}

const hi = (name: string) => `<p style="margin:0 0 10px;font-size:16px;line-height:24px;font-weight:600;color:${INK}">Hi ${esc(firstName(name))},</p>`;
const p = (html: string) => `<p style="margin:0;font-size:15px;line-height:24px;color:${BODY};${JUSTIFY}">${html}</p>`;
const savedReason = "You're getting this because you saved this business on Durqo and agreed to Durqo emails.";

// ---------- Price drop ----------
export type PriceDropEmail = { name: string; title: string; category: string | null; from: number; to: number; pct: number; listingUrl: string; unsubscribeUrl: string };

export const priceDropSubject = (a: { title: string; pct: number; to: number }) => `Price drop: ${a.title} is now ${money(a.to)} (${a.pct}% less)`;

export function renderPriceDropEmail(a: PriceDropEmail) {
  const hero = `${pill(`&#8595; Price dropped ${a.pct}%`)}
    <div class="ht" style="margin-top:16px;font-size:24px;line-height:31px;font-weight:800;color:#ffffff;letter-spacing:-.01em">${esc(a.title)}</div>
    ${a.category ? `<div style="margin-top:6px;font-size:13px;color:#94A3B8">${esc(a.category)}</div>` : ""}
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:20px"><tr>
      <td style="font-size:18px;color:#94A3B8;text-decoration:line-through;padding-right:14px;vertical-align:baseline">${money(a.from)}</td>
      <td style="font-size:34px;line-height:38px;font-weight:800;color:${MINT};letter-spacing:-.02em;vertical-align:baseline">${money(a.to)}</td>
    </tr></table>
    <div style="margin-top:6px;font-size:13px;font-weight:600;color:#CBD5E1">You save ${money(a.from - a.to)}</div>`;
  const body =
    row(`${hi(a.name)}${p(`A business you saved just got cheaper. The seller lowered the price from <b>${money(a.from)}</b> to <b>${money(a.to)}</b>.`)}`) +
    cta(a.listingUrl, "See the listing", "Ask the seller a question or make an offer. Payment is always held by Durqo until the handover.");
  return shell({ tag: "Saved business", preheader: `${a.title} is now ${money(a.to)}, down ${a.pct}%.`, hero, body: body + `<tr><td style="height:26px"></td></tr>`, reason: savedReason, unsubscribeUrl: a.unsubscribeUrl });
}

// ---------- Sold ----------
export type SimilarListing = { title: string; price: number | null; category: string | null; url: string };
export type SoldEmail = { name: string; title: string; categoryId: string | null; category: string | null; similar: SimilarListing[]; unsubscribeUrl: string };

export const soldSubject = (a: { title: string }) => `${a.title} has been sold`;

export function renderSoldEmail(a: SoldEmail) {
  const hero = `${pill("Sold", "rgba(255,255,255,.12)", "#E2E8F0")}
    <div class="ht" style="margin-top:16px;font-size:24px;line-height:31px;font-weight:800;color:#ffffff;letter-spacing:-.01em">${esc(a.title)}</div>
    <div style="margin-top:8px;font-size:15px;line-height:22px;color:#CBD5E1">This business you saved has found a new owner.</div>`;
  const cards = a.similar
    .map(
      (s) => `<tr><td style="padding:0 0 10px"><a href="${s.url}" style="text-decoration:none">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-left:4px solid ${GREEN};border-radius:12px;background:#ffffff"><tr>
        <td style="padding:14px 16px"><div style="font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:${MUTED}">${esc(s.category ?? "Business")}</div>
          <div style="margin-top:4px;font-size:16px;line-height:22px;font-weight:700;color:${NAVY}">${esc(s.title)}</div></td>
        <td align="right" style="padding:14px 16px;white-space:nowrap;font-size:18px;font-weight:800;color:${GREEN_D}">${s.price != null ? money(s.price) : ""}</td>
      </tr></table></a></td></tr>`
    )
    .join("");
  const browse = `${SITE}/buy${a.categoryId ? `?category=${encodeURIComponent(a.categoryId)}` : ""}`;
  const body =
    row(`${hi(a.name)}${p("Good businesses go fast on Durqo. To be first next time, set the categories and budget you want in your account; we'll email you the day a matching business is listed.")}`) +
    (cards
      ? row(`<div style="font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:${MUTED};margin-bottom:12px">Similar businesses for sale now</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${cards}</table>`)
      : "") +
    cta(browse, a.similar.length ? "See more like this" : "Browse businesses for sale") +
    `<tr><td class="px" align="center" style="padding:4px 32px 26px"><a href="${SITE}/dashboard/buyer/account#alert-preferences" style="font-size:14px;font-weight:600;color:${GREEN_D};text-decoration:none">Choose which new businesses you hear about</a></td></tr>`;
  return shell({ tag: "Saved business", preheader: `${a.title} was sold. Here are similar businesses for sale now.`, hero, body, reason: savedReason, unsubscribeUrl: a.unsubscribeUrl });
}

// ---------- Monthly seller report ----------
export type ReportListing = { title: string; url: string; verified: boolean; n: ListingNumbers; tip: string };
export type SellerReportEmail = { name: string; monthLabel: string; prevLabel: string; listings: ReportListing[]; unsubscribeUrl: string };

export const sellerReportSubject = (a: { monthLabel: string; listings: ReportListing[] }) => {
  const views = a.listings.reduce((s, l) => s + l.n.views, 0);
  return `Your ${a.monthLabel.split(" ")[0]} on Durqo: ${views} ${views === 1 ? "view" : "views"}`;
};

function bigStat(label: string, value: number, sub: string) {
  return `<td class="st" width="33%" valign="top" style="padding:0 6px">
    <div style="border-radius:14px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.10);padding:14px 14px">
      <div style="font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#94A3B8">${label}</div>
      <div style="margin-top:4px;font-size:30px;line-height:34px;font-weight:800;color:${MINT};letter-spacing:-.02em">${value.toLocaleString("en-US")}</div>
      <div style="margin-top:2px;font-size:12px;line-height:16px;color:#CBD5E1;min-height:16px">${sub}</div>
    </div></td>`;
}

export function renderSellerReportEmail(a: SellerReportEmail) {
  const sum = (k: keyof ListingNumbers) => a.listings.reduce((s, l) => s + l.n[k], 0);
  const views = sum("views"), before = sum("views_before"), saves = sum("saves");
  const enquiries = sum("messages") + sum("questions") + sum("offers");
  const hero = `${pill("Monthly report")}
    <div class="ht" style="margin-top:16px;font-size:24px;line-height:31px;font-weight:800;color:#ffffff;letter-spacing:-.01em">Your ${esc(a.monthLabel)} on Durqo</div>
    <div style="margin-top:6px;font-size:14px;color:#CBD5E1">${a.listings.length} live ${a.listings.length === 1 ? "listing" : "listings"}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px -6px 0"><tr>
      ${bigStat("Views", views, changeText(views, before, a.prevLabel))}
      ${bigStat("New saves", saves, "people who saved it")}
      ${bigStat("Enquiries", enquiries, "messages and offers")}
    </tr></table>`;
  const cards = a.listings
    .map((l) => {
      const mini = (k: string, v: number) =>
        `<td align="center" width="20%" style="padding:10px 4px;border-right:1px solid ${LINE}"><div style="font-size:18px;font-weight:800;color:${NAVY}">${v}</div><div style="font-size:11px;color:${MUTED}">${k}</div></td>`;
      const trend = changeText(l.n.views, l.n.views_before, a.prevLabel);
      return `<tr><td style="padding:0 0 14px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-radius:14px;background:#ffffff">
        <tr><td style="padding:16px 18px 6px">
          <a href="${l.url}" style="font-size:16px;line-height:22px;font-weight:800;color:${NAVY};text-decoration:none">${esc(l.title)}</a>
          ${l.verified || trend ? `<div style="margin-top:3px;font-size:12px;color:${MUTED}">${l.verified ? `<b style="color:${GREEN_D}">&#10003; Verified</b>${trend ? " &middot; " : ""}` : ""}${trend ? `Views ${trend}` : ""}</div>` : ""}
        </td></tr>
        <tr><td style="padding:6px 18px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${SOFT};border-radius:10px"><tr>
          ${mini("views", l.n.views)}${mini("saves", l.n.saves)}${mini("messages", l.n.messages)}${mini("questions", l.n.questions)}
          <td align="center" width="20%" style="padding:10px 4px"><div style="font-size:18px;font-weight:800;color:${NAVY}">${l.n.offers}</div><div style="font-size:11px;color:${MUTED}">offers</div></td>
        </tr></table></td></tr>
        <tr><td style="padding:12px 18px 16px;font-size:13px;line-height:20px;color:#064E3B">
          <span style="display:inline-block;padding:2px 8px;margin-right:6px;border-radius:6px;background:#ECFDF5;color:${GREEN_D};font-size:11px;font-weight:800">TIP</span>${esc(l.tip)}
        </td></tr>
      </table></td></tr>`;
    })
    .join("");
  const body =
    row(`${hi(a.name)}${p(`Here is how your ${a.listings.length === 1 ? "listing" : "listings"} did in ${esc(a.monthLabel)}. Every number is counted from real activity on Durqo; your own visits are not included.`)}`) +
    row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${cards}</table>`, "22px 32px 0") +
    cta(`${SITE}/dashboard/seller`, "Open your dashboard", "Edit your listing, answer messages and see every offer.");
  return shell({
    tag: "Seller report",
    preheader: `${views} views, ${saves} new saves and ${enquiries} enquiries in ${a.monthLabel}.`,
    hero,
    body: body + `<tr><td style="height:26px"></td></tr>`,
    reason: "You're getting this monthly report because you sell on Durqo and agreed to Durqo emails.",
    unsubscribeUrl: a.unsubscribeUrl,
  });
}

// ---------- Verification refresh reminder (28 Dec 2026, owner) ----------
// Checks no longer expire. Six months after a check, the seller is reminded
// once that a fresh check reads better to buyers. Optional; nothing ends.
export type VerificationRefreshEmail = { name: string; title: string; checks: string[]; editUrl: string };

export const verificationRefreshSubject = (a: { title: string }) => `Refresh the checks on ${a.title}? Buyers like recent ones`;
export function renderVerificationRefreshEmail(a: VerificationRefreshEmail) {
  const list = a.checks.map((c) => `<li style="margin:0 0 4px">${esc(c)}</li>`).join("");
  return shell({
    tag: "Your listing",
    preheader: `Some checks on ${a.title} are more than 6 months old. Your Verified badge stays.`,
    hero: `${pill("Verified badge stays")}<div class="ht" style="margin-top:14px;font-size:24px;line-height:31px;font-weight:800;color:#ffffff">Your checks are over 6 months old</div>`,
    body:
      row(hi(a.name) + p(`These checks on <strong>${esc(a.title)}</strong> were done more than 6 months ago:`) + `<ul style="margin:10px 0 0 18px;padding:0;font-size:15px;line-height:23px;color:${BODY}">${list}</ul>`) +
      row(p("Nothing ends and your Verified badge stays. Buyers can see when each check was done, and recent numbers usually get more offers. If you like, send fresh proof from your listing and Durqo will check it again."), "16px 32px 0") +
      cta(a.editUrl, "Refresh my checks", "This is optional. We send this reminder only once for each check."),
    reason: "You're getting this because you have a live listing on Durqo.",
    unsubscribeUrl: `${SITE}/dashboard/account`,
  });
}
