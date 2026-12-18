// Dec 17, 2026: branded email sent when admin rejects an identity
// verification, with the reasons, the details and whether the seller can
// resubmit (profiles.verification_resubmit_allowed, migration 075).

import { esc, paragraphs, shell } from "@/lib/listing-action-email";

export const VERIFICATION_REJECT_REASONS = [
  "The photo is blurry or unreadable",
  "Part of the document is cut off or covered",
  "The document has expired",
  "The name doesn't match the legal name you entered",
  "The front or back side is missing",
  "This document type isn't accepted",
  "The document looks edited or isn't genuine",
] as const;

export interface VerificationRejectedEmail {
  name: string;
  reasons: string[];
  message: string;
  resubmitAllowed: boolean;
  // Dec 17, 2026: "name" = only the legal name needs correcting; the
  // uploaded documents are kept.
  resubmitScope?: "documents" | "name";
  verificationUrl: string;
}

export function verificationRejectedSubject(a: VerificationRejectedEmail) {
  if (a.resubmitAllowed && a.resubmitScope === "name") return "Please correct your legal name to finish verification";
  return a.resubmitAllowed
    ? "Your identity verification needs another try"
    : "Your identity verification wasn't approved";
}

export function renderVerificationRejectedEmail(a: VerificationRejectedEmail) {
  const parts = (a.name || "there").trim().split(/\s+/);
  const first = parts.length > 1 && /^(md\.?|mohammad|mohammed|muhammad|mohd\.?)$/i.test(parts[0]) ? parts[1] : parts[0];

  const reasonRows = a.reasons
    .map(
      (r) => `<tr>
      <td valign="top" style="width:28px;padding:8px 0"><span style="display:inline-block;width:20px;height:20px;border-radius:999px;background:#FEE2E2;color:#B91C1C;font-size:12px;font-weight:800;line-height:20px;text-align:center">&times;</span></td>
      <td valign="top" style="padding:8px 0;font-size:14px;line-height:21px;color:#0F172A;font-weight:600">${esc(r)}</td>
    </tr>`
    )
    .join("");

  const nameOnly = a.resubmitAllowed && a.resubmitScope === "name";
  const next = nameOnly
    ? `<tr><td style="padding:20px 28px 0">
          <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B;margin-bottom:6px">How to fix it</div>
          <ol style="margin:0;padding-left:18px;font-size:14px;line-height:22px;color:#334155">
            <li>Open your Verification page.</li>
            <li>Correct your legal name so it matches your document exactly, letter for letter.</li>
            <li>Submit. <strong style="color:#0F172A">You don't need to upload your documents again</strong>, we'll review them with the corrected name.</li>
          </ol>
        </td></tr>
        <tr><td align="center" style="padding:24px 28px 26px">
          <a href="${a.verificationUrl}" style="display:inline-block;background:#10B981;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:13px 26px;border-radius:12px">Correct my legal name</a>
        </td></tr>`
    : a.resubmitAllowed
    ? `<tr><td style="padding:20px 28px 0">
          <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B;margin-bottom:6px">How to resubmit</div>
          <ol style="margin:0;padding-left:18px;font-size:14px;line-height:22px;color:#334155">
            <li>Fix the points above. Take a clear, well-lit photo of the whole document, with no glare or fingers covering it.</li>
            <li>Make sure the legal name you enter matches the document exactly.</li>
            <li>Open your Verification page and submit again. We usually review within 1–2 business days.</li>
          </ol>
        </td></tr>
        <tr><td align="center" style="padding:24px 28px 26px">
          <a href="${a.verificationUrl}" style="display:inline-block;background:#10B981;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:13px 26px;border-radius:12px">Resubmit my documents</a>
        </td></tr>`
    : `<tr><td style="padding:20px 28px 26px">
          <div style="border:1px solid #E2E8F0;background:#F8FAFC;border-radius:12px;padding:14px 16px;font-size:14px;line-height:22px;color:#334155">
            <strong style="color:#0F172A">This decision is final.</strong> Resubmission isn't available for this account. If you believe this is a mistake, reply to this email and our team will take another look.
          </div>
        </td></tr>`;

  const body = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="background:#0B1324;padding:26px 28px">
          <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:${a.resubmitAllowed ? "#FEF3C7;color:#92400E" : "#FEE2E2;color:#B91C1C"};font-size:12px;font-weight:700">${a.resubmitAllowed ? "Action needed" : "Not approved"}</span>
          <div style="margin-top:14px;font-size:22px;line-height:28px;font-weight:800;color:#ffffff;letter-spacing:-.01em">${
            nameOnly
              ? "Please correct your legal name"
              : a.resubmitAllowed
                ? "We couldn't verify your identity yet"
                : "Your identity verification wasn't approved"
          }</div>
        </td></tr>
        <tr><td style="padding:24px 28px 4px">
          <p style="margin:0 0 12px;font-size:15px;line-height:23px;color:#0F172A">Hi ${esc(first)},</p>
          <p style="margin:0 0 6px;font-size:14px;line-height:22px;color:#334155">Our team reviewed the documents you submitted for identity verification and couldn't approve them${
            nameOnly
              ? " yet, because the legal name you entered doesn't match the document. Your documents are fine, so you only need to correct the name."
              : a.resubmitAllowed
                ? " this time. Here's what needs fixing."
                : "."
          }</p>
        </td></tr>
        ${
          a.reasons.length
            ? `<tr><td style="padding:16px 28px 0">
          <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B">Why it wasn't approved</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px">${reasonRows}</table>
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
        ${next}
        <tr><td style="padding:0 28px 26px">
          <div style="border-top:1px solid #EEF2F7;padding-top:16px;font-size:13px;line-height:20px;color:#64748B">Questions? Reply to this email or write to <a href="mailto:support@durqo.com" style="color:#047857;text-decoration:none">support@durqo.com</a>.</div>
        </td></tr>
      </table>`;

  return shell({
    tag: "Identity verification",
    body,
    footer: `You received this because you submitted identity documents on Durqo. Durqo &middot; <a href="https://www.durqo.com" style="color:#94A3B8">durqo.com</a>`,
  });
}
