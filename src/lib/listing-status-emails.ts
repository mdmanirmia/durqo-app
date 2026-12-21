// Dec 21, 2026: branded seller emails for "listing submitted" and "listing
// is now live" (they used to be two plain paragraphs). Built from the
// shared email kit (src/lib/email-kit.ts) inside the usual Durqo shell().
// The live email carries the Featured offer ($5 for 7 days); when the seller
// ticked "Feature this listing" on the new-listing form, the offer is the
// main next step.

import { shell } from "@/lib/listing-action-email";
import { button, esc, featureRows, greeting, helpFooter, hero, label, para, section, supportLink, textLink, C } from "@/lib/email-kit";
import { FEATURED_DAYS, FEATURED_PRICE_USD } from "@/lib/featured-config";

const usd = (n: number) => "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });

function listingCard(title: string, price: number | null, pill: string, pillBg: string, pillFg: string) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${C.line};border-left:4px solid ${C.green};border-radius:14px;background:#ffffff">
      <tr><td style="padding:16px 20px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td valign="top">
            <div style="font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:${C.muted}">Your listing</div>
            <div style="margin-top:5px;font-size:18px;line-height:24px;font-weight:800;color:${C.navy}">${esc(title)}</div>
            ${price != null ? `<div style="margin-top:6px;font-size:15px;font-weight:700;color:${C.greenDark}">${usd(price)}</div>` : ""}
          </td>
          <td valign="top" align="right" style="white-space:nowrap;padding-left:12px">
            <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${pillBg};color:${pillFg};font-size:11px;font-weight:700">${pill}</span>
          </td>
        </tr></table>
      </td></tr>
    </table>`;
}

function featuredBox(featureUrl: string, requested: boolean) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-radius:16px;background:${C.navy};background-image:linear-gradient(135deg,${C.navy} 0%,${C.navy2} 100%)">
      <tr><td style="padding:22px 24px">
        <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:#0F1B33;border:1px solid #F59E0B;color:#FCD34D;font-size:11px;font-weight:800;letter-spacing:.14em">&#10022; FEATURED</span>
        <div style="margin-top:12px;font-size:19px;line-height:26px;font-weight:800;color:#ffffff">${requested ? "Activate your Featured listing" : "Get in front of more buyers"}</div>
        <div style="margin-top:6px;font-size:14px;line-height:22px;color:#CBD5E1;text-align:justify">${
          requested
            ? "You asked to feature this listing. Pay once and it goes straight into Featured listings on the Durqo homepage and to the top of the marketplace, with a gold Featured label."
            : "Show it in Featured listings on the Durqo homepage and at the top of the marketplace, with a gold Featured label."
        }</div>
        <div style="margin-top:14px;font-size:22px;font-weight:800;color:#FCD34D">$${FEATURED_PRICE_USD} <span style="font-size:13px;font-weight:600;color:#94A3B8">for ${FEATURED_DAYS} days &middot; pay in BDT or USD</span></div>
        <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px"><tr><td bgcolor="#FBBF24" style="border-radius:12px;background:#FBBF24">
          <a href="${featureUrl}" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:800;color:#451A03;text-decoration:none;border-radius:12px">${requested ? "Feature my listing" : "Feature this listing"} &rarr;</a>
        </td></tr></table>
      </td></tr>
    </table>`;
}

// ---------- Submitted for review ----------

export interface ListingSubmittedEmail {
  sellerName: string;
  title: string;
  price: number | null;
  featuredRequested: boolean;
  dashboardUrl: string;
}

export function listingSubmittedSubject(a: ListingSubmittedEmail) {
  return `We've received "${a.title}" and it's now in review`;
}

export function renderListingSubmittedEmail(a: ListingSubmittedEmail) {
  const body = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${hero({ pill: "In review", pillBg: "#E0F2FE", pillFg: "#075985", title: "Your listing has been submitted" })}
        ${section(
          greeting(a.sellerName) +
            para(
              "Thank you for listing your business on Durqo. Our team checks every listing by hand before it goes live, so buyers can trust what they see. This usually takes 1 to 3 business days, and we'll email you as soon as it's live.",
              true
            ),
          "26px 32px 0"
        )}
        ${section(listingCard(a.title, a.price, "In review", "#E0F2FE", "#075985"))}
        ${section(
          label("What happens next") +
            featureRows([
              { icon: "1", title: "We review your listing", text: "We check the details, income and proof you added." },
              { icon: "2", title: "It goes live", text: "Once approved, buyers can see it on the marketplace." },
              {
                icon: "3",
                title: a.featuredRequested ? "Activate Featured" : "Talk to buyers",
                text: a.featuredRequested
                  ? `We'll send you a link to pay $${FEATURED_PRICE_USD} in BDT or USD, and your listing will be Featured for ${FEATURED_DAYS} days.`
                  : "Answer their questions in Messages and close the deal safely in the Transfer Room.",
              },
            ]),
          "24px 32px 0"
        )}
        ${button(a.dashboardUrl, "Go to your seller dashboard")}
        ${helpFooter(`If we need anything else, we'll email you. Questions? Just reply to this email or write to ${supportLink}.`)}
      </table>`;
  return shell({
    tag: "Listing review",
    body,
    footer: `You received this because you listed a business on Durqo. Durqo &middot; <a href="https://www.durqo.com" style="color:#94A3B8">durqo.com</a>`,
  });
}

// ---------- Approved and live ----------

export interface ListingLiveEmail {
  sellerName: string;
  title: string;
  price: number | null;
  listingUrl: string;
  featureUrl: string;
  featuredRequested: boolean;
}

export function listingLiveSubject(a: ListingLiveEmail) {
  return `Good news: "${a.title}" is now live on Durqo`;
}

export function renderListingLiveEmail(a: ListingLiveEmail) {
  const body = `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${hero({ pill: "Approved", pillBg: "#D1FAE5", pillFg: "#047857", title: "Your listing is now live" })}
        ${section(
          greeting(a.sellerName) +
            para(
              "Good news! Our team reviewed your listing and it's now live on the Durqo marketplace, where buyers can find it, message you and make a purchase.",
              true
            ),
          "26px 32px 0"
        )}
        ${section(listingCard(a.title, a.price, "Live", "#D1FAE5", "#047857"))}
        ${a.featuredRequested ? section(featuredBox(a.featureUrl, true), "22px 32px 0") : ""}
        ${button(a.listingUrl, "View your listing")}
        ${a.featuredRequested ? "" : section(featuredBox(a.featureUrl, false), "8px 32px 0")}
        ${section(
          label("Tips to sell faster") +
            featureRows([
              { icon: "&#128172;", title: "Reply to buyers quickly", text: "Fast answers in Messages build trust and win deals." },
              { icon: "&#128200;", title: "Keep your numbers up to date", text: "Add each new month's income so buyers see recent results." },
              { icon: "&#128279;", title: "Share your listing", text: "Post the link on Facebook and in your groups to reach more buyers." },
            ]),
          "24px 32px 0"
        )}
        ${textLink(a.listingUrl, "Open your listing &rarr;")}
        ${helpFooter(`Questions about selling? Just reply to this email or write to ${supportLink}.`)}
      </table>`;
  return shell({
    tag: "Listing review",
    body,
    footer: `You received this because you listed a business on Durqo. Durqo &middot; <a href="https://www.durqo.com" style="color:#94A3B8">durqo.com</a>`,
  });
}
