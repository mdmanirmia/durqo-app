// Dec 13, 2026: "Action required" requests on a listing (see migration
// 071_listing_action_requests.sql). Branded emails in the same card style
// as the admin order alerts (src/lib/order-alert-email.ts).

// Quick checklist items admin can tick in the "Action required" dialog.
// Admin can also write anything else in the details box.
export const ACTION_PRESET_ITEMS = [
  "Proof of revenue (revenue screenshots or payout statements)",
  "Proof of expenses / monthly profit",
  "Business link is not working or is incorrect",
  "Revenue or profit figures don't match your proof",
  "Traffic proof (connect Google Analytics or add screenshots)",
  "Proof of ownership (domain, store or account access)",
  "Clearer or more business screenshots",
  "More detail in the business description",
] as const;

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export function paragraphs(text: string) {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 10px;font-size:14px;line-height:22px;color:#334155">${esc(p).replace(/\n/g, "<br/>")}</p>`)
    .join("");
}

export function shell(opts: { tag: string; body: string; footer: string }) {
  return `<!doctype html>
<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/><meta charset="utf-8"/></head>
<body style="margin:0;padding:0;background:#EEF2F7;font-family:${FONT}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF2F7">
<tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">
    <tr><td style="padding:0 4px 14px;font-size:22px;font-weight:800;letter-spacing:-.02em;color:#0B1324">durqo<span style="color:#10B981">.</span>
      <span style="font-size:12px;font-weight:600;color:#64748B;letter-spacing:0;margin-left:6px">${opts.tag}</span></td></tr>
    <tr><td style="background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 10px 30px -18px rgba(11,19,36,.35)">
      ${opts.body}
    </td></tr>
    <tr><td style="padding:16px 8px;text-align:center;font-size:12px;line-height:18px;color:#94A3B8">
      ${opts.footer}
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

function checklist(items: string[]) {
  if (items.length === 0) return "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:4px">
    ${items
      .map(
        (it) => `<tr>
      <td valign="top" style="width:26px;padding:7px 0">
        <span style="display:inline-block;width:18px;height:18px;border-radius:5px;border:2px solid #DC2626;box-sizing:border-box"></span>
      </td>
      <td valign="top" style="padding:7px 0;font-size:14px;line-height:21px;color:#0F172A;font-weight:600">${esc(it)}</td>
    </tr>`
      )
      .join("")}
  </table>`;
}

export interface SellerActionEmail {
  sellerName: string;
  listingTitle: string;
  listingStatus: string; // listings.status
  items: string[];
  message: string;
  editUrl: string;
  dashboardUrl: string;
  // Present for a follow-up reminder.
  reminder?: { count: number; note: string; firstSentAt: string };
  // Dec 13, 2026: the listing was live and has been moved to draft
  // (unpublished) until the request is resolved.
  paused?: boolean;
}

export function sellerActionSubject(a: SellerActionEmail) {
  return a.reminder
    ? `Reminder: action still needed on "${a.listingTitle}"`
    : `Action required: "${a.listingTitle}" on Durqo`;
}

export function renderSellerActionEmail(a: SellerActionEmail) {
  const live = a.listingStatus === "published";
  const paused = !!a.paused;
  const first = (a.sellerName || "there").trim().split(/\s+/)[0];
  const intro = paused
    ? "We reviewed your listing and need a few updates to keep it accurate for buyers. While we wait, it has been temporarily unpublished (moved to Draft), so buyers can't see it. As soon as our team confirms the updates, it goes live again automatically."
    : live
      ? "We reviewed your live listing and need a few updates to keep it accurate for buyers."
      : "Thanks for submitting your listing. Before we can approve and publish it, we need a few things from you.";
  const firstSent = a.reminder
    ? new Date(a.reminder.firstSentAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
    : "";

  const body = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="background:#0B1324;padding:26px 28px">
          <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:${a.reminder ? "#FEF3C7" : "#FEE2E2"};color:${a.reminder ? "#92400E" : "#B91C1C"};font-size:12px;font-weight:700">${a.reminder ? "Reminder" : "Action required"}</span>
          <div style="margin-top:14px;font-size:22px;line-height:28px;font-weight:800;color:#ffffff;letter-spacing:-.01em">${
            a.reminder
              ? "Your listing is still waiting on a few updates"
              : paused
                ? "Your listing is temporarily unpublished"
                : live
                  ? "Please update your listing"
                  : "A few things are needed before we publish"
          }</div>
          <div style="margin-top:8px;font-size:14px;line-height:21px;color:#CBD5E1">${esc(a.listingTitle)}</div>
        </td></tr>
        <tr><td style="padding:24px 28px 4px">
          <p style="margin:0 0 12px;font-size:15px;line-height:23px;color:#0F172A">Hi ${esc(first)},</p>
          <p style="margin:0 0 6px;font-size:14px;line-height:22px;color:#334155">${
            a.reminder
              ? `This is a friendly reminder about the request we sent on ${firstSent}. ${paused ? "Your listing stays unpublished until these are sorted, then it goes live again automatically." : live ? "Please make these updates so your listing stays accurate for buyers." : "Your listing can't be approved until these are sorted."}`
              : intro
          }</p>
        </td></tr>
        ${
          a.reminder && a.reminder.note.trim()
            ? `<tr><td style="padding:10px 28px 0">
          <div style="border-left:3px solid #F59E0B;background:#FFFBEB;border-radius:8px;padding:12px 14px">${paragraphs(a.reminder.note)}</div>
        </td></tr>`
            : ""
        }
        ${
          a.items.length > 0
            ? `<tr><td style="padding:18px 28px 0">
          <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B">What we need</div>
          ${checklist(a.items)}
        </td></tr>`
            : ""
        }
        ${
          a.message.trim()
            ? `<tr><td style="padding:16px 28px 0">
          <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B;margin-bottom:8px">Details from the Durqo team</div>
          <div style="border:1px solid #E2E8F0;background:#F8FAFC;border-radius:12px;padding:14px 16px">${paragraphs(a.message)}</div>
        </td></tr>`
            : ""
        }
        <tr><td style="padding:20px 28px 0">
          <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B;margin-bottom:6px">What to do next</div>
          <ol style="margin:0;padding-left:18px;font-size:14px;line-height:22px;color:#334155">
            <li>Open your listing and update the details or upload the documents above.</li>
            <li>On your seller dashboard, click <b>I've made the changes</b> so we know to review it again.</li>
          </ol>
        </td></tr>
        <tr><td align="center" style="padding:24px 28px 8px">
          <a href="${a.editUrl}" style="display:inline-block;background:#10B981;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:13px 26px;border-radius:12px">Update your listing</a>
        </td></tr>
        <tr><td align="center" style="padding:0 28px 26px">
          <a href="${a.dashboardUrl}" style="font-size:13px;font-weight:600;color:#047857;text-decoration:none">Go to your seller dashboard &rarr;</a>
        </td></tr>
        <tr><td style="padding:0 28px 26px">
          <div style="border-top:1px solid #EEF2F7;padding-top:16px;font-size:13px;line-height:20px;color:#64748B">Questions? Just reply to this email or write to <a href="mailto:support@durqo.com" style="color:#047857;text-decoration:none">support@durqo.com</a>.</div>
        </td></tr>
      </table>`;

  return shell({
    tag: "Listing review",
    body,
    footer: `You received this because you listed a business on Durqo. Durqo &middot; <a href="https://www.durqo.com" style="color:#94A3B8">durqo.com</a>`,
  });
}

export interface AdminSellerRespondedEmail {
  sellerName: string;
  sellerId: string;
  listingTitle: string;
  listingStatus: string;
  items: string[];
  sellerNote: string;
  previewUrl: string;
  adminListingsUrl: string;
}

export function adminSellerRespondedSubject(a: AdminSellerRespondedEmail) {
  return `Seller updated "${a.listingTitle}" (action required)`;
}

export function renderAdminSellerRespondedEmail(a: AdminSellerRespondedEmail) {
  const body = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="background:#0B1324;padding:26px 28px">
          <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:#D1FAE5;color:#065F46;font-size:12px;font-weight:700">Seller responded</span>
          <div style="margin-top:14px;font-size:22px;line-height:28px;font-weight:800;color:#ffffff;letter-spacing:-.01em">${esc(a.sellerName)} says the changes are done</div>
          <div style="margin-top:8px;font-size:14px;line-height:21px;color:#CBD5E1">${esc(a.listingTitle)} &middot; ${a.listingStatus === "published" ? "Live listing" : a.listingStatus === "pending_review" ? "In review" : esc(a.listingStatus)}</div>
        </td></tr>
        ${
          a.items.length
            ? `<tr><td style="padding:22px 28px 0">
          <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B">What was requested</div>
          <ul style="margin:8px 0 0;padding-left:18px;font-size:14px;line-height:22px;color:#0F172A">${a.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>
        </td></tr>`
            : ""
        }
        <tr><td style="padding:18px 28px 0">
          <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B;margin-bottom:8px">Seller's note</div>
          <div style="border:1px solid #E2E8F0;background:#F8FAFC;border-radius:12px;padding:14px 16px">${
            a.sellerNote.trim() ? paragraphs(a.sellerNote) : `<p style="margin:0;font-size:14px;color:#64748B">No note added.</p>`
          }</div>
        </td></tr>
        <tr><td align="center" style="padding:24px 28px 10px">
          <a href="${a.previewUrl}" style="display:inline-block;background:#10B981;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:13px 26px;border-radius:12px">Review the listing</a>
        </td></tr>
        <tr><td align="center" style="padding:0 28px 26px">
          <a href="${a.adminListingsUrl}" style="font-size:13px;font-weight:600;color:#047857;text-decoration:none">Open Listings in admin &rarr;</a>
          &nbsp;&middot;&nbsp;
          <a href="https://www.durqo.com/dashboard/admin/users/${a.sellerId}" style="font-size:13px;font-weight:600;color:#047857;text-decoration:none">Seller profile &rarr;</a>
        </td></tr>
      </table>`;
  return shell({
    tag: "Admin alert",
    body,
    footer: `Sent to support@durqo.com. Durqo &middot; <a href="https://www.durqo.com" style="color:#94A3B8">durqo.com</a>`,
  });
}

// ---------------------------------------------------------------------------
// Dec 13, 2026: live listing paused / live again notices.

export function sellerLiveAgainSubject(title: string) {
  return `Your listing "${title}" is live again on Durqo`;
}

export function renderSellerLiveAgainEmail(a: { sellerName: string; listingTitle: string; listingUrl: string; dashboardUrl: string }) {
  const first = (a.sellerName || "there").trim().split(/\s+/)[0];
  const body = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="background:#0B1324;padding:26px 28px">
          <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:#D1FAE5;color:#065F46;font-size:12px;font-weight:700">Live again</span>
          <div style="margin-top:14px;font-size:22px;line-height:28px;font-weight:800;color:#ffffff;letter-spacing:-.01em">Thanks, your listing is back on the marketplace</div>
          <div style="margin-top:8px;font-size:14px;line-height:21px;color:#CBD5E1">${esc(a.listingTitle)}</div>
        </td></tr>
        <tr><td style="padding:24px 28px 4px">
          <p style="margin:0 0 12px;font-size:15px;line-height:23px;color:#0F172A">Hi ${esc(first)},</p>
          <p style="margin:0;font-size:14px;line-height:22px;color:#334155">Our team checked your updates and everything looks good. Your listing has been published again and buyers can see it now.</p>
        </td></tr>
        <tr><td align="center" style="padding:24px 28px 8px">
          <a href="${a.listingUrl}" style="display:inline-block;background:#10B981;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:13px 26px;border-radius:12px">View your listing</a>
        </td></tr>
        <tr><td align="center" style="padding:0 28px 26px">
          <a href="${a.dashboardUrl}" style="font-size:13px;font-weight:600;color:#047857;text-decoration:none">Go to your seller dashboard &rarr;</a>
        </td></tr>
      </table>`;
  return shell({
    tag: "Listing review",
    body,
    footer: `You received this because you listed a business on Durqo. Durqo &middot; <a href="https://www.durqo.com" style="color:#94A3B8">durqo.com</a>`,
  });
}

export interface AdminListingNotice {
  kind: "paused" | "live_again";
  listingTitle: string;
  sellerName: string;
  sellerId: string;
  items: string[];
  message: string;
  previewUrl: string;
  adminListingsUrl: string;
}

export function adminListingNoticeSubject(a: AdminListingNotice) {
  return a.kind === "paused"
    ? `Unpublished for action required: "${a.listingTitle}"`
    : `Live again after action required: "${a.listingTitle}"`;
}

export function renderAdminListingNoticeEmail(a: AdminListingNotice) {
  const paused = a.kind === "paused";
  const body = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="background:#0B1324;padding:26px 28px">
          <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:${paused ? "#FEE2E2" : "#D1FAE5"};color:${paused ? "#B91C1C" : "#065F46"};font-size:12px;font-weight:700">${paused ? "Moved to Draft" : "Published again"}</span>
          <div style="margin-top:14px;font-size:22px;line-height:28px;font-weight:800;color:#ffffff;letter-spacing:-.01em">${
            paused ? "A live listing was unpublished for Action required" : "The Action required was resolved and the listing is live again"
          }</div>
          <div style="margin-top:8px;font-size:14px;line-height:21px;color:#CBD5E1">${esc(a.listingTitle)} &middot; ${esc(a.sellerName)}</div>
        </td></tr>
        ${
          a.items.length
            ? `<tr><td style="padding:22px 28px 0">
          <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B">Requested</div>
          <ul style="margin:8px 0 0;padding-left:18px;font-size:14px;line-height:22px;color:#0F172A">${a.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>
        </td></tr>`
            : ""
        }
        ${
          a.message.trim()
            ? `<tr><td style="padding:14px 28px 0"><div style="border:1px solid #E2E8F0;background:#F8FAFC;border-radius:12px;padding:14px 16px">${paragraphs(a.message)}</div></td></tr>`
            : ""
        }
        <tr><td style="padding:16px 28px 0;font-size:14px;line-height:22px;color:#334155">${
          paused
            ? "The seller has been emailed. The listing goes live again automatically when you click Mark resolved or Publish."
            : "The seller has been emailed that the listing is live again."
        }</td></tr>
        <tr><td align="center" style="padding:22px 28px 10px">
          <a href="${a.previewUrl}" style="display:inline-block;background:#10B981;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:13px 26px;border-radius:12px">${paused ? "Preview the listing" : "View the listing"}</a>
        </td></tr>
        <tr><td align="center" style="padding:0 28px 26px">
          <a href="${a.adminListingsUrl}" style="font-size:13px;font-weight:600;color:#047857;text-decoration:none">Open Listings in admin &rarr;</a>
          &nbsp;&middot;&nbsp;
          <a href="https://www.durqo.com/dashboard/admin/users/${a.sellerId}" style="font-size:13px;font-weight:600;color:#047857;text-decoration:none">Seller profile &rarr;</a>
        </td></tr>
      </table>`;
  return shell({
    tag: "Admin alert",
    body,
    footer: `Sent to support@durqo.com. Durqo &middot; <a href="https://www.durqo.com" style="color:#94A3B8">durqo.com</a>`,
  });
}
