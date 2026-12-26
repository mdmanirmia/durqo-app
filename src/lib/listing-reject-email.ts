// Dec 15, 2026: email sent to the seller when admin rejects a listing, with
// the reasons admin picked and the details they wrote (listing_rejections,
// migration 074). Same branded card style as the "Action required" emails.

import { esc, paragraphs, shell } from "@/lib/listing-action-email";

// Quick reasons admin can tick in the Reject dialog. Admin can also add
// their own reasons and write details.
export const REJECT_PRESET_REASONS = [
  "No proof of revenue was provided",
  "Revenue or profit figures could not be verified",
  "The business link doesn't work or is incorrect",
  "Ownership of the business could not be confirmed",
  "Listing information is incomplete or inaccurate",
  "This type of business isn't allowed on Durqo",
  "Duplicate of another listing",
  "Price is far above what the numbers support",
] as const;

export interface SellerRejectedEmail {
  sellerName: string;
  listingTitle: string;
  reasons: string[];
  message: string;
  newListingUrl: string;
  dashboardUrl: string;
}

export function sellerRejectedSubject(a: SellerRejectedEmail) {
  return `Your listing "${a.listingTitle}" wasn't approved`;
}

function reasonList(items: string[]) {
  if (items.length === 0) return "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px">
    ${items
      .map(
        (it) => `<tr>
      <td valign="top" style="width:28px;padding:8px 0">
        <span style="display:inline-block;width:20px;height:20px;border-radius:999px;background:#FEE2E2;color:#B91C1C;font-size:12px;font-weight:800;line-height:20px;text-align:center">&times;</span>
      </td>
      <td valign="top" style="padding:8px 0;font-size:14px;line-height:21px;color:#0F172A;font-weight:600">${esc(it)}</td>
    </tr>`
      )
      .join("")}
  </table>`;
}

export function renderSellerRejectedEmail(a: SellerRejectedEmail) {
  // "Md Badsha Sordar" -> "Badsha": skip a leading Md/Mohammad-style prefix.
  const parts = (a.sellerName || "there").trim().split(/\s+/);
  const first = parts.length > 1 && /^(md\.?|mohammad|mohammed|muhammad|mohd\.?)$/i.test(parts[0]) ? parts[1] : parts[0];
  const body = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="background:#0B1324;padding:26px 28px">
          <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:#FEE2E2;color:#B91C1C;font-size:12px;font-weight:700">Not approved</span>
          <div style="margin-top:14px;font-size:22px;line-height:28px;font-weight:800;color:#ffffff;letter-spacing:-.01em">Your listing wasn't approved</div>
          <div style="margin-top:8px;font-size:14px;line-height:21px;color:#CBD5E1">${esc(a.listingTitle)}</div>
        </td></tr>
        <tr><td style="padding:24px 28px 4px">
          <p style="margin:0 0 12px;font-size:15px;line-height:23px;color:#0F172A">Hi ${esc(first)},</p>
          <p style="margin:0 0 6px;font-size:14px;line-height:22px;color:#334155">Thank you for listing your business on Durqo. Our team reviewed it carefully and couldn't approve it for the marketplace this time. Here's why, so you know exactly what to fix.</p>
        </td></tr>
        ${
          a.reasons.length > 0
            ? `<tr><td style="padding:16px 28px 0">
          <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B">Why it wasn't approved</div>
          ${reasonList(a.reasons)}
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
          <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B;margin-bottom:6px">What you can do next</div>
          <ol style="margin:0;padding-left:18px;font-size:14px;line-height:22px;color:#334155">
            <li>Sort out the points above, for example by gathering your proof of revenue or fixing the business link.</li>
            <li>Submit the business again as a new listing. We'll review it as soon as it comes in.</li>
          </ol>
        </td></tr>
        <tr><td align="center" style="padding:24px 28px 8px">
          <a href="${a.newListingUrl}" style="display:inline-block;background:#10B981;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:13px 26px;border-radius:12px">Submit a new listing</a>
        </td></tr>
        <tr><td align="center" style="padding:0 28px 26px">
          <a href="${a.dashboardUrl}" style="font-size:13px;font-weight:600;color:#047857;text-decoration:none">Go to your seller dashboard &rarr;</a>
        </td></tr>
        <tr><td style="padding:0 28px 26px">
          <div style="border-top:1px solid #EEF2F7;padding-top:16px;font-size:13px;line-height:20px;color:#64748B">Think we got something wrong, or have a question? Just reply to this email or write to <a href="mailto:support@durqo.com" style="color:#047857;text-decoration:none">support@durqo.com</a>.</div>
        </td></tr>
      </table>`;

  return shell({
    tag: "Listing review",
    body,
    footer: `You received this because you listed a business on Durqo. Durqo &middot; <a href="https://www.durqo.com" style="color:#94A3B8">durqo.com</a>`,
  });
}
