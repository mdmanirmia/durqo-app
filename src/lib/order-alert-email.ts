// Nov 30, 2026 ("email er design ta valo kore dao"): the admin alert email
// for unpaid / cancelled checkouts (src/lib/order-alerts.ts), laid out like
// a small Durqo card. Plain tables and inline styles only, so it renders
// the same in Gmail, Outlook and phone mail apps.

export type OrderAlertKind = "unpaid" | "cancelled";

export interface OrderAlertPerson {
  id: string;
  name: string;
  email: string | null;
  country: string | null;
}

export interface OrderAlertEmail {
  kind: OrderAlertKind;
  orderId: string;
  listingTitle: string;
  listingUrl: string | null;
  amountUsd: number;
  amountBdt: number | null;
  paymentMethod: string;
  // 26 Dec 2026 (P0-8): why it was cancelled, or the last payment problem.
  reason?: string | null;
  startedAt: string; // ISO
  buyer: OrderAlertPerson;
  seller: OrderAlertPerson;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

function personCell(role: string, p: OrderAlertPerson) {
  return `
    <td width="50%" valign="top" style="padding:0 6px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #E2E8F0;border-radius:12px;background:#F8FAFC">
        <tr><td style="padding:14px 16px">
          <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B">${role}</div>
          <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:8px"><tr>
            <td valign="middle" style="width:34px;height:34px;border-radius:17px;background:#0B1324;color:#ffffff;font-size:12px;font-weight:700;text-align:center">${esc(initials(p.name))}</td>
            <td valign="middle" style="padding-left:10px;font-size:15px;font-weight:700;color:#0F172A">${esc(p.name)}</td>
          </tr></table>
          <div style="margin-top:10px;font-size:13px;line-height:20px;color:#334155">
            ${p.email ? `<a href="mailto:${esc(p.email)}" style="color:#047857;text-decoration:none">${esc(p.email)}</a>` : "No email"}<br/>
            ${esc(p.country ?? "Country not set")}
          </div>
          <a href="https://www.durqo.com/dashboard/admin/users/${p.id}" style="display:inline-block;margin-top:10px;font-size:12px;font-weight:700;color:#0B1324;text-decoration:none">View profile &rarr;</a>
        </td></tr>
      </table>
    </td>`;
}

function row(label: string, value: string, last = false) {
  return `<tr>
    <td style="padding:12px 0;${last ? "" : "border-bottom:1px solid #EEF2F7;"}font-size:13px;color:#64748B;width:150px" valign="top">${label}</td>
    <td style="padding:12px 0;${last ? "" : "border-bottom:1px solid #EEF2F7;"}font-size:14px;color:#0F172A;font-weight:600" valign="top">${value}</td>
  </tr>`;
}

export function orderAlertSubject(a: OrderAlertEmail) {
  return `${a.kind === "cancelled" ? "Payment cancelled" : "Unpaid checkout"} - ${a.listingTitle} (${usd(a.amountUsd)})`;
}

export function renderOrderAlertEmail(a: OrderAlertEmail) {
  const cancelled = a.kind === "cancelled";
  const badge = cancelled
    ? { text: "Payment cancelled", bg: "#FEE2E2", fg: "#B91C1C" }
    : { text: "Awaiting payment", bg: "#FEF3C7", fg: "#92400E" };
  const headline = cancelled ? "A buyer's payment was cancelled" : "A buyer started checkout but hasn't paid";
  const sub = cancelled
    ? "The payment was cancelled or failed, so this order did not go through."
    : "The order has been waiting for payment for more than 30 minutes.";
  const started = new Date(a.startedAt).toLocaleString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const amount = `${usd(a.amountUsd)}${a.amountBdt != null ? ` <span style="color:#64748B;font-weight:500">(&#2547;${Math.round(a.amountBdt).toLocaleString("en-US")})</span>` : ""}`;

  return `<!doctype html>
<html><head><meta name="viewport" content="width=device-width,initial-scale=1"/><meta charset="utf-8"/></head>
<body style="margin:0;padding:0;background:#EEF2F7;font-family:${FONT}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF2F7">
<tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">
    <!-- Brand -->
    <tr><td style="padding:0 4px 14px;font-size:22px;font-weight:800;letter-spacing:-.02em;color:#0B1324">durqo<span style="color:#10B981">.</span>
      <span style="font-size:12px;font-weight:600;color:#64748B;letter-spacing:0;margin-left:6px">Admin alert</span></td></tr>

    <!-- Card -->
    <tr><td style="background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 10px 30px -18px rgba(11,19,36,.35)">
      <!-- Header -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="background:#0B1324;padding:26px 28px">
          <span style="display:inline-block;padding:5px 12px;border-radius:999px;background:${badge.bg};color:${badge.fg};font-size:12px;font-weight:700">${badge.text}</span>
          <div style="margin-top:14px;font-size:22px;line-height:28px;font-weight:800;color:#ffffff;letter-spacing:-.01em">${headline}</div>
          <div style="margin-top:6px;font-size:14px;line-height:21px;color:#CBD5E1">${sub}</div>
        </td></tr>
      </table>

      <!-- Listing -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="padding:24px 28px 6px">
          <div style="font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B">Listing</div>
          <div style="margin-top:6px;font-size:18px;line-height:25px;font-weight:800;color:#0F172A">${esc(a.listingTitle)}</div>
          ${a.listingUrl ? `<a href="${a.listingUrl}" style="display:inline-block;margin-top:6px;font-size:13px;color:#047857;text-decoration:none;word-break:break-all">${esc(a.listingUrl.replace("https://", ""))}</a>` : ""}
        </td></tr>
        <tr><td style="padding:8px 28px 4px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            ${row("Amount", amount)}
            ${row("Payment method", esc(a.paymentMethod))}
            ${a.reason ? row(a.kind === "cancelled" ? "Reason" : "Payment problem", esc(a.reason)) : ""}
            ${row("Checkout started", `${started} UTC`)}
            ${row("Order ID", `#${esc(a.orderId.slice(0, 8).toUpperCase())}`, true)}
          </table>
        </td></tr>
      </table>

      <!-- People -->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="padding:14px 22px 8px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            ${personCell("Buyer", a.buyer)}
            ${personCell("Seller", a.seller)}
          </tr></table>
        </td></tr>
        <tr><td align="center" style="padding:18px 28px 28px">
          <a href="https://www.durqo.com/dashboard/admin/orders" style="display:inline-block;background:#10B981;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;padding:13px 26px;border-radius:12px">Open Orders in admin</a>
        </td></tr>
      </table>
    </td></tr>

    <!-- Footer -->
    <tr><td style="padding:16px 8px;text-align:center;font-size:12px;line-height:18px;color:#94A3B8">
      Sent to support@durqo.com once per order. Durqo &middot; <a href="https://www.durqo.com" style="color:#94A3B8">durqo.com</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}
