// Dec 21, 2026: building blocks for Durqo's customer-facing emails (buyer
// checkout reminders, valuation follow-ups). Email-safe: tables and inline
// styles only, no images, so they look the same with images blocked.
// Paragraphs are justified, per the site owner ("para justify koro");
// the short one-line feature texts stay left-aligned so phones don't show
// wide gaps between words.

import { esc } from "@/lib/listing-action-email";

export { esc };

export const C = {
  navy: "#0B1324",
  navy2: "#16233F",
  green: "#10B981",
  greenDark: "#047857",
  greenSoft: "#ECFDF5",
  greenLine: "#A7F3D0",
  mint: "#34D399",
  ink: "#0F172A",
  body: "#334155",
  muted: "#64748B",
  line: "#E2E8F0",
  soft: "#F8FAFC",
};

const JUSTIFY = "text-align:justify;text-justify:inter-word;hyphens:auto;-webkit-hyphens:auto";

export function firstName(name: string) {
  // "Md Badsha Sordar" -> "Badsha": skip a leading Md/Mohammad-style prefix.
  const parts = (name || "there").trim().split(/\s+/);
  return parts.length > 1 && /^(md\.?|mohammad|mohammed|muhammad|mohd\.?)$/i.test(parts[0]) ? parts[1] : parts[0];
}

export const usd = (n: number) =>
  "$" + n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });

// Navy hero with a soft gradient (solid navy where gradients aren't shown).
export function hero(opts: { pill: string; pillBg: string; pillFg: string; title: string; sub?: string; big?: string }) {
  return `<tr><td bgcolor="${C.navy}" style="background:${C.navy};background-image:linear-gradient(135deg,${C.navy} 0%,${C.navy2} 100%);padding:30px 32px 28px">
      <span style="display:inline-block;padding:6px 13px;border-radius:999px;background:${opts.pillBg};color:${opts.pillFg};font-size:12px;font-weight:700;letter-spacing:.02em">${opts.pill}</span>
      ${opts.sub ? `<div style="margin-top:16px;font-size:13px;line-height:18px;color:#94A3B8">${opts.sub}</div>` : ""}
      ${opts.big ? `<div style="margin-top:4px;font-size:32px;line-height:38px;font-weight:800;color:${C.mint};letter-spacing:-.02em">${opts.big}</div>` : ""}
      <div style="margin-top:${opts.big ? "10px" : "16px"};font-size:${opts.big ? "16px" : "24px"};line-height:${opts.big ? "23px" : "30px"};font-weight:${opts.big ? "600" : "800"};color:#ffffff;letter-spacing:-.01em">${opts.title}</div>
    </td></tr>`;
}

export function greeting(name: string) {
  return `<p style="margin:0 0 12px;font-size:16px;line-height:24px;font-weight:600;color:${C.ink}">Hi ${esc(firstName(name))},</p>`;
}

export function para(html: string, last = false) {
  return `<p style="margin:0 0 ${last ? 0 : 12}px;font-size:15px;line-height:24px;color:${C.body};${JUSTIFY}">${html}</p>`;
}

export function section(inner: string, pad = "22px 32px 0") {
  return `<tr><td style="padding:${pad}">${inner}</td></tr>`;
}

export function label(text: string) {
  return `<div style="font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:${C.muted};margin-bottom:10px">${text}</div>`;
}

// Checkout progress: done, done, current.
export function stepper(steps: { label: string; state: "done" | "current" }[]) {
  const cells = steps
    .map((s, i) => {
      const dot =
        s.state === "done"
          ? `<span style="display:inline-block;width:26px;height:26px;border-radius:999px;background:${C.green};color:#ffffff;font-size:13px;font-weight:800;line-height:26px;text-align:center">&#10003;</span>`
          : `<span style="display:inline-block;width:22px;height:22px;border-radius:999px;border:2px solid ${C.green};background:#ffffff;color:${C.greenDark};font-size:12px;font-weight:800;line-height:22px;text-align:center">${i + 1}</span>`;
      return `<td align="center" valign="top" width="${Math.floor(100 / steps.length)}%" style="padding:0 4px">
        ${dot}
        <div style="margin-top:6px;font-size:12px;line-height:16px;font-weight:${s.state === "current" ? 800 : 600};color:${s.state === "current" ? C.ink : C.muted}">${s.label}</div>
      </td>`;
    })
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${C.line};border-radius:14px;background:${C.soft}">
      <tr><td style="padding:16px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${cells}</tr></table></td></tr>
    </table>`;
}

// A business card: green edge, name, price, small status pill.
export function businessCard(opts: { title: string; price: string; pill: string }) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${C.line};border-left:4px solid ${C.green};border-radius:14px;background:#ffffff">
      <tr><td style="padding:18px 20px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td valign="top">
            <div style="font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:${C.muted}">Business</div>
            <div style="margin-top:5px;font-size:18px;line-height:24px;font-weight:800;color:${C.navy}">${esc(opts.title)}</div>
          </td>
          <td valign="top" align="right" style="white-space:nowrap;padding-left:12px">
            <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${C.greenSoft};color:${C.greenDark};font-size:11px;font-weight:700">${opts.pill}</span>
          </td>
        </tr></table>
        <div style="margin-top:12px;font-size:26px;line-height:30px;font-weight:800;color:${C.greenDark};letter-spacing:-.01em">${opts.price}</div>
      </td></tr>
    </table>`;
}

// Icon rows, e.g. buyer protection or "how selling works".
export function featureRows(items: { icon: string; title: string; text: string }[]) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
    ${items
      .map(
        (it) => `<tr>
      <td valign="top" style="width:46px;padding:8px 0">
        <span style="display:inline-block;width:34px;height:34px;border-radius:10px;background:${C.greenSoft};border:1px solid ${C.greenLine};color:${C.greenDark};font-size:15px;font-weight:800;line-height:34px;text-align:center">${it.icon}</span>
      </td>
      <td valign="top" style="padding:8px 0">
        <div style="font-size:15px;line-height:21px;font-weight:700;color:${C.ink}">${esc(it.title)}</div>
        <div style="margin-top:2px;font-size:14px;line-height:21px;color:${C.muted}">${esc(it.text)}</div>
      </td>
    </tr>`
      )
      .join("")}
  </table>`;
}

export function tip(html: string) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${C.greenLine};background:${C.greenSoft};border-radius:14px">
      <tr><td style="padding:16px 18px;font-size:14px;line-height:22px;color:#064E3B;${JUSTIFY}">${html}</td></tr>
    </table>`;
}

export function button(href: string, text: string) {
  return `<tr><td align="center" style="padding:28px 32px 10px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="${C.green}" style="border-radius:12px;background:${C.green}">
        <a href="${href}" style="display:inline-block;padding:15px 34px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px">${text} &rarr;</a>
      </td></tr></table>
    </td></tr>`;
}

export function textLink(href: string, text: string) {
  return `<tr><td align="center" style="padding:4px 32px 24px">
      <a href="${href}" style="font-size:14px;font-weight:600;color:${C.greenDark};text-decoration:none">${text}</a>
    </td></tr>`;
}

export function helpFooter(html: string) {
  return `<tr><td style="padding:0 32px 28px">
      <div style="border-top:1px solid #EEF2F7;padding-top:18px;font-size:13px;line-height:21px;color:${C.muted};${JUSTIFY}">${html}</div>
    </td></tr>`;
}

export const supportLink = `<a href="mailto:support@durqo.com" style="color:${C.greenDark};text-decoration:none;font-weight:600">support@durqo.com</a>`;
