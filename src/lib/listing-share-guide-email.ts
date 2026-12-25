// Seller guide: share your live listing in relevant Facebook groups to reach
// more buyers, while keeping every conversation, payment and handover on
// Durqo. The rules box mirrors the Terms: payments only through the Platform
// (Section 05) and no going around the Platform to avoid the Success Fee
// (Section 07, Prohibited Conduct).
//
// Own responsive shell (same look as the shared Durqo shell) so phones get
// tight side margins: the shared one keeps 12px outside + 32px inside, which
// left a narrow column of text on a 390px screen.

import { esc } from "@/lib/listing-action-email";
import { stripOverviewMarkup } from "@/lib/overview-format";

export interface ListingShareGuideEmail {
  sellerName: string;
  title: string;
  category: string | null;
  listingUrl: string;
  // Facts from the listing, used in the ready-to-post text when present.
  teaser?: string | null;
  revenue?: number | null; // monthly, USD
  profit?: number | null; // monthly, USD
  ageYears?: number | null;
  location?: string | null;
}

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const NAVY = "#0B1324", NAVY2 = "#16233F", GREEN = "#10B981", GREEN_D = "#047857", MINT = "#34D399";
const INK = "#0F172A", BODY = "#334155", MUTED = "#64748B", LINE = "#E2E8F0", SOFT = "#F8FAFC";

function firstName(name: string) {
  const parts = (name || "there").trim().split(/\s+/);
  return parts.length > 1 && /^(md\.?|mohammad|mohammed|muhammad|mohd\.?)$/i.test(parts[0]) ? parts[1] : parts[0];
}

export function listingShareGuideSubject(a: ListingShareGuideEmail) {
  return `"${a.title}" is live. Here's how to get more buyers`;
}

const PREHEADER = "A ready-made Facebook post, the best groups to share in, and how to keep every deal safe on Durqo.";

const money = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
function ageText(y: number) {
  if (y < 1) { const m = Math.max(1, Math.round(y * 12)); return `${m} month${m === 1 ? "" : "s"}`; }
  const r = Math.round(y * 10) / 10;
  return `${r} year${r === 1 ? "" : "s"}`;
}

// The ready-made post, built from the listing's own numbers. Plain text so
// it copies cleanly from any mail app. No price: it can change, and the
// link shows the current one.
export function sharePostText(a: ListingShareGuideEmail) {
  const meta = [a.category ? `🏷️ ${a.category}` : "", a.location ? `📍 ${a.location}` : ""].filter(Boolean).join("  ·  ");
  const facts: string[] = [];
  if (a.revenue && a.revenue > 0) {
    facts.push(`✅ Revenue: ${money(a.revenue)}/month`);
    if (a.profit != null && a.profit > 0) facts.push(`✅ Profit: ${money(a.profit)}/month`);
  } else if (a.revenue === 0) {
    facts.push("✅ Pre-revenue, ready to grow");
  }
  if (a.ageYears && a.ageYears > 0) facts.push(`✅ Running for ${ageText(a.ageYears)}`);
  return [
    `🔥 Online business for sale: ${a.title}`,
    meta,
    "",
    a.teaser ? `📝 ${a.teaser}` : null,
    a.teaser ? "" : null,
    ...facts,
    facts.length ? "" : null,
    "🔒 Listed on Durqo: every listing is reviewed before it goes live, and the buyer's payment is held until the handover is approved.",
    "",
    "👉 Price, full numbers and details:",
    a.listingUrl,
    "",
    "Interested? Message me on Durqo.",
  ]
    .filter((l): l is string => l !== null)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\n+/, "");
}

// a padded body row; .px tightens the side padding on phones
const row = (inner: string, top = 26) => `<tr><td class="px" style="padding:${top}px 32px 0">${inner}</td></tr>`;
const label = (t: string) => `<div style="font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:${MUTED};margin-bottom:12px">${t}</div>`;

function heroFlow() {
  const node = (bg: string, glyph: string, title: string, sub: string) => `<td class="fn" valign="top" align="center" width="30%">
      <div style="width:52px;height:52px;margin:0 auto;border-radius:16px;background:${bg};color:#ffffff;font-size:24px;font-weight:800;line-height:52px;text-align:center;font-family:Arial,Helvetica,sans-serif">${glyph}</div>
      <div style="margin-top:10px;font-size:14px;line-height:18px;font-weight:700;color:#ffffff">${title}</div>
      <div class="fs" style="margin-top:3px;font-size:12px;line-height:16px;color:#94A3B8">${sub}</div>
    </td>`;
  const arrow = `<td valign="top" align="center" width="5%" style="padding-top:16px;font-size:18px;line-height:20px;color:${MINT}">&rarr;</td>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px;border-radius:16px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.10)">
      <tr><td style="padding:18px 10px 16px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          ${node("#1877F2", "f", "You share", "in Facebook groups")}
          ${arrow}
          ${node("#7C3AED", "&#128065;", "Buyers visit", "your Durqo listing")}
          ${arrow}
          ${node(GREEN, "&#10003;", "Safe deal", "payment held by Durqo")}
        </tr></table>
      </td></tr>
    </table>`;
}

function hero(a: ListingShareGuideEmail) {
  return `<tr><td class="hx" bgcolor="${NAVY}" style="background:${NAVY};background-image:radial-gradient(circle at 100% 0%,rgba(16,185,129,.28) 0%,rgba(16,185,129,0) 55%),linear-gradient(135deg,${NAVY} 0%,${NAVY2} 100%);padding:30px 32px 28px">
      <span style="display:inline-block;padding:6px 13px;border-radius:999px;background:rgba(52,211,153,.14);border:1px solid rgba(52,211,153,.4);color:#A7F3D0;font-size:12px;font-weight:700;letter-spacing:.02em">&#10022; Seller guide &middot; 2-minute read</span>
      <div style="margin-top:16px;font-size:27px;line-height:33px;font-weight:800;color:#ffffff;letter-spacing:-.01em">Bring more buyers to<br/><span style="color:${MINT}">${esc(a.title)}</span></div>
      <div style="margin-top:10px;font-size:15px;line-height:23px;color:#CBD5E1">Share it in the right Facebook groups. More people see it, they click through to Durqo, and the deal stays safe here.</div>
      ${heroFlow()}
    </td></tr>`;
}

function linkCard(a: ListingShareGuideEmail) {
  const fb = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(a.listingUrl)}`;
  const wa = `https://wa.me/?text=${encodeURIComponent(sharePostText(a))}`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${LINE};border-radius:16px;background:#ffffff">
      <tr><td style="padding:18px 18px 16px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td valign="middle">
            <div style="font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:${MUTED}">Your listing</div>
            <div style="margin-top:4px;font-size:19px;line-height:25px;font-weight:800;color:${NAVY}">${esc(a.title)}</div>
          </td>
          <td valign="middle" align="right" style="white-space:nowrap;padding-left:10px">
            <span style="display:inline-block;padding:5px 11px;border-radius:999px;background:#D1FAE5;color:${GREEN_D};font-size:12px;font-weight:700">&#9679; Live</span>
          </td>
        </tr></table>
        <div style="margin-top:12px;padding:11px 13px;border-radius:10px;background:${SOFT};border:1px dashed #CBD5E1;font-size:14px;line-height:20px;font-weight:600;color:${INK};word-break:break-all">${esc(a.listingUrl)}</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px"><tr>
          <td align="center" bgcolor="#1877F2" style="border-radius:12px;background:#1877F2">
            <a href="${fb}" style="display:block;padding:14px 20px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px">Share on Facebook &rarr;</a>
          </td>
        </tr></table>
        <div style="margin-top:12px;text-align:center;font-size:14px;line-height:20px;color:${MUTED}">or <a href="${wa}" style="color:#128C7E;font-weight:700;text-decoration:none">share on WhatsApp &rarr;</a></div>
        <div style="margin-top:10px;font-size:13px;line-height:19px;color:${MUTED}">Your listing's share image, with its category and key details, appears automatically with the link.</div>
      </td></tr>
    </table>`;
}

function postBox(text: string) {
  const html = esc(text).replace(/\n/g, "<br/>");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:16px;background:${SOFT};border:1px solid ${LINE}">
      <tr><td style="padding:16px 18px;font-size:15px;line-height:23px;color:${INK}">${html}</td></tr>
    </table>
    <div style="margin-top:8px;font-size:13px;line-height:19px;color:${MUTED}">Built from your listing. Copy it, add a personal line if you like, and post.</div>`;
}

function tiles() {
  const t = (icon: string, title: string, text: string, right = false) => `<td class="tile" valign="top" width="50%" style="padding:${right ? "0 0 10px 5px" : "0 5px 10px 0"}">
      <div style="height:100%;border:1px solid ${LINE};border-radius:14px;background:#ffffff;padding:14px 14px 15px">
        <div style="font-size:15px;line-height:20px;font-weight:700;color:${INK}"><span style="font-size:17px;margin-right:6px">${icon}</span>${title}</div>
        <div style="margin-top:4px;font-size:13px;line-height:19px;color:${MUTED}">${text}</div>
      </div>
    </td>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr>
        ${t("&#128722;", "Buy and sell groups", "Where people trade websites, apps, Facebook pages and online stores.")}
        ${t("&#127919;", "Groups for your niche", "E-commerce, blogging, YouTube or app groups, wherever your buyer is.", true)}
      </tr><tr>
        ${t("&#128640;", "Startup groups", "Entrepreneur and business communities, in Bangladesh and abroad.")}
        ${t("&#128100;", "Your own network", "Your profile and page, LinkedIn and WhatsApp. Friends often know a buyer.", true)}
      </tr>
    </table>`;
}

function dos() {
  const d = (title: string, text: string) => `<tr>
      <td valign="top" style="width:30px;padding:7px 0"><span style="display:inline-block;width:20px;height:20px;border-radius:999px;background:#D1FAE5;color:${GREEN_D};font-size:12px;font-weight:800;line-height:20px;text-align:center">&#10003;</span></td>
      <td valign="top" style="padding:7px 0;font-size:14px;line-height:21px;color:${BODY}"><b style="color:${INK}">${title}</b> ${text}</td>
    </tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${d("Read each group's rules first.", "Some groups allow sale posts only on certain days or need admin approval.")}
      ${d("Post once per group.", "Posting the same thing again and again looks like spam and gets removed.")}
      ${d("Reply to comments politely.", "Answer briefly, then invite them to message you on Durqo.")}
    </table>`;
}

function rulesBox() {
  const r = (t: string) => `<tr>
      <td valign="top" style="width:30px;padding:7px 0"><span style="display:inline-block;width:20px;height:20px;border-radius:999px;background:#F59E0B;color:#ffffff;font-size:12px;font-weight:800;line-height:20px;text-align:center">!</span></td>
      <td valign="top" style="padding:7px 0;font-size:14px;line-height:21px;color:#78350F">${t}</td>
    </tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #FCD34D;border-radius:16px;background:#FFFBEB">
      <tr><td style="padding:20px 20px 18px">
        <div style="font-size:18px;line-height:24px;font-weight:800;color:#78350F">&#128274; Keep the deal on Durqo</div>
        <div style="margin-top:6px;font-size:14px;line-height:22px;color:#92400E">Facebook brings people to your listing. The deal itself always happens on Durqo.</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px">
          ${r("<b>Send interested buyers to your listing link.</b> Ask them to message you and buy there, not in comments or Messenger.")}
          ${r("<b>Never take payment directly</b> by bKash, Nagad, bank transfer or any other way outside Durqo.")}
          ${r("<b>Don't share logins, files or private details</b> until the buyer has paid on Durqo and you're in the Transfer Room.")}
        </table>
        <div style="margin-top:12px;padding-top:12px;border-top:1px solid #FDE68A;font-size:13px;line-height:20px;color:#92400E">On Durqo the buyer's payment is held safely until the handover is approved, so buyers trust you and you get paid without risk. A deal outside Durqo has none of that protection, and moving a deal off Durqo to avoid the fee is against our Terms.</div>
      </td></tr>
    </table>`;
}

export function renderListingShareGuideEmail(a: ListingShareGuideEmail) {
  const fb = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(a.listingUrl)}`;
  return `<!doctype html>
<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/><meta charset="utf-8"/>
<style>
  @media only screen and (max-width:520px){
    .outer{padding:14px 6px !important}
    .px{padding-left:18px !important;padding-right:18px !important}
    .hx{padding:24px 18px 22px !important}
    .fs{display:none !important}
    .tile{display:block !important;width:100% !important;padding:0 0 10px 0 !important}
  }
</style></head>
<body style="margin:0;padding:0;background:#EEF2F7;font-family:${FONT}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${PREHEADER}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF2F7">
<tr><td class="outer" align="center" style="padding:28px 12px">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">
    <tr><td style="padding:0 6px 14px;font-size:22px;font-weight:800;letter-spacing:-.02em;color:${NAVY}">durqo<span style="color:${GREEN}">.</span>
      <span style="font-size:12px;font-weight:600;color:${MUTED};letter-spacing:0;margin-left:6px">Seller guide</span></td></tr>
    <tr><td style="background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 10px 30px -18px rgba(11,19,36,.35)">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${hero(a)}
        ${row(`<p style="margin:0 0 10px;font-size:16px;line-height:24px;font-weight:600;color:${INK}">Hi ${esc(firstName(a.sellerName))},</p>
          <p style="margin:0;font-size:15px;line-height:24px;color:${BODY}">Here's everything you need: your share link, a ready-made post, the best groups to use, and one important rule that keeps every deal safe.</p>`)}
        ${row(linkCard(a), 22)}
        ${row(label("Ready-to-post text") + postBox(sharePostText(a)))}
        ${row(label("Where to share") + tiles())}
        ${row(label("Post the right way") + dos(), 16)}
        ${row(rulesBox(), 22)}
        <tr><td class="px" align="center" style="padding:24px 32px 6px">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="${GREEN}" style="border-radius:12px;background:${GREEN}">
            <a href="${fb}" style="display:inline-block;padding:14px 30px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px">Share my listing now &rarr;</a>
          </td></tr></table>
        </td></tr>
        <tr><td class="px" style="padding:20px 32px 26px">
          <div style="border-top:1px solid #EEF2F7;padding-top:16px;font-size:13px;line-height:21px;color:${MUTED}">Questions about selling? Just reply to this email or write to <a href="mailto:support@durqo.com" style="color:${GREEN_D};text-decoration:none;font-weight:600">support@durqo.com</a>.</div>
        </td></tr>
      </table>
    </td></tr>
    <tr><td style="padding:16px 8px;text-align:center;font-size:12px;line-height:18px;color:#94A3B8">
      You received this because your listing is live on Durqo. Durqo &middot; <a href="https://www.durqo.com" style="color:#94A3B8">durqo.com</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

// The first two sentences of the seller's overview (up to ~400 characters),
// so the post says clearly what the business is.
export function shortDescription(overview: string) {
  const text = stripOverviewMarkup(overview).replace(/^#+\s*/gm, "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  const sentences = text.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [text];
  let out = "";
  for (const s of sentences.slice(0, 2)) {
    if ((out + s).trim().length > 400) break;
    out += s;
  }
  out = out.trim() || (text.length > 400 ? `${text.slice(0, 397).replace(/\s+\S*$/, "")}…` : text);
  return out;
}
