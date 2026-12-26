import { SALE_OUTCOME_LABEL } from "@/lib/sale-outcome";
import { ImageResponse } from "next/og";
import { createElement } from "react";
import { OG_ICONS } from "@/lib/og-icons";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getListingBySlug } from "@/lib/data/listings.server";
import { CATEGORY_MAP } from "@/lib/categories";
import { fmtUSD } from "@/lib/format";
import { CATEGORY_ACCENTS } from "@/lib/category-accents";
import { stripOverviewMarkup } from "@/lib/overview-format";
import { formatLocation } from "@/lib/format-location";

// Dec 23, 2026 ("protota business er jonno alada alada photo ase jeno social
// media te share korle"): every listing gets its own share image built from
// its real listing data (title, category, income; no price, Dec 23), instead of the
// one generic Durqo picture. Only figures the seller entered are shown.

export const alt = "Business for sale on Durqo";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
// Rebuild at most hourly so price or income edits show up on new shares.
export const revalidate = 3600;

const NAVY = "#0B1324";
const GREEN = "#34D399";
const INK = "#0B1324";

async function font(weight: number) {
  return readFile(join(process.cwd(), `assets/og/roboto-latin-${weight}-normal.woff`));
}

function shortTitle(t: string) {
  const s = t.trim().replace(/\s+/g, " ");
  return s.length > 90 ? `${s.slice(0, 87).replace(/\s+\S*$/, "")}…` : s;
}

function ageText(years?: number) {
  if (years === undefined || years === null || Number.isNaN(years)) return null;
  if (years < 1) {
    const m = Math.max(1, Math.round(years * 12));
    return `${m} month${m === 1 ? "" : "s"}`;
  }
  const y = Math.round(years * 10) / 10;
  return `${y} year${y === 1 ? "" : "s"}`;
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const listing = await getListingBySlug(slug);
  const [f400, f500, f700, f900] = await Promise.all([font(400), font(500), font(700), font(900)]);
  const fonts = [
    { name: "Roboto", data: f400, weight: 400 as const, style: "normal" as const },
    { name: "Roboto", data: f500, weight: 500 as const, style: "normal" as const },
    { name: "Roboto", data: f700, weight: 700 as const, style: "normal" as const },
    { name: "Roboto", data: f900, weight: 900 as const, style: "normal" as const },
  ];

  const isPublic = listing && (listing.rawStatus === "published" || listing.rawStatus === "sold");

  // Unknown or private listing: a plain Durqo card (never leaks a draft).
  if (!listing || !isPublic) {
    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: NAVY, fontFamily: "Roboto", color: "white" }}>
          <div style={{ display: "flex", fontSize: 96, fontWeight: 900, letterSpacing: -2 }}>
            durqo<span style={{ color: GREEN }}>.</span>
          </div>
          <div style={{ display: "flex", fontSize: 40, fontWeight: 500, marginTop: 12 }}>Buy what&apos;s already working.</div>
        </div>
      ),
      { ...size, fonts },
    );
  }

  const category = CATEGORY_MAP[listing.categoryId]?.name ?? listing.categoryId;
  const accent = CATEGORY_ACCENTS[listing.categoryId] ?? GREEN;
  const title = shortTitle(listing.title);
  const titleSize = title.length <= 28 ? 64 : title.length <= 50 ? 54 : 44;
  const sold = listing.rawStatus === "sold";

  // First sentence of the seller's own overview, as a one-line teaser.
  const overview = stripOverviewMarkup(listing.overview ?? "").replace(/^#+\s*/gm, "").replace(/\s+/g, " ").trim();
  const teaser = overview.length > 0 ? (overview.length > 95 ? `${overview.slice(0, 92).replace(/\s+\S*$/, "")}…` : overview) : "";

  const revenue = listing.quickStats.monthly_income as number | undefined;
  const expenseTotal = listing.monthlyExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const profit = revenue !== undefined ? (listing.monthlyExpenses.length > 0 ? revenue - expenseTotal : revenue) : undefined;
  const preRevenue = revenue === undefined || revenue === 0;
  const age = ageText(listing.businessAgeYears);

  type Row = { icon: string; label: string; value: string; color?: string };
  const rows: Row[] = [];
  if (preRevenue) rows.push({ icon: "_prerev", label: "Income", value: "Pre-revenue" });
  else {
    if (revenue !== undefined) rows.push({ icon: "_revenue", label: "Revenue / mo", value: fmtUSD(revenue) });
    if (profit !== undefined)
      rows.push(
        profit < 0
          ? { icon: "_loss", label: "Loss / mo", value: `-${fmtUSD(-profit)}`, color: "#DC2626" }
          : { icon: "_profit", label: "Profit / mo", value: fmtUSD(profit), color: profit > 0 ? "#059669" : INK },
      );
  }
  if (age) rows.push({ icon: "_age", label: "Business age", value: age });
  const loc = listing.location ? formatLocation(listing.location) : "";
  if (rows.length < 5 && loc && loc.length <= 18) rows.push({ icon: "_location", label: "Location", value: loc });
  if (rows.length < 5 && listing.createdAt) {
    const d = new Date(listing.createdAt);
    if (!Number.isNaN(d.getTime())) rows.push({ icon: "_listed", label: "Listed", value: d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }) });
  }
  const catIcon = OG_ICONS[listing.categoryId] ? listing.categoryId : "websites";

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", fontFamily: "Roboto", color: "white", position: "relative", backgroundColor: NAVY }}>
        {/* soft glows */}
        <div style={{ position: "absolute", left: -260, bottom: -320, width: 760, height: 760, display: "flex", backgroundImage: "radial-gradient(circle, rgba(16,185,129,0.30) 0%, rgba(16,185,129,0) 62%)" }} />
        <div style={{ position: "absolute", right: -200, top: -260, width: 760, height: 760, display: "flex", backgroundImage: `radial-gradient(circle, ${accent}38 0%, rgba(11,19,36,0) 60%)` }} />
        {/* fine grid */}
        <div style={{ position: "absolute", inset: 0, display: "flex", backgroundImage: "linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)", backgroundSize: "48px 48px" }} />

        {/* left column */}
        <div style={{ display: "flex", flexDirection: "column", width: 700, padding: "56px 0 52px 64px" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <div style={{ display: "flex", fontSize: 44, fontWeight: 900, letterSpacing: -1 }}>
              durqo<span style={{ color: GREEN }}>.</span>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                marginLeft: 22,
                fontSize: 17,
                fontWeight: 700,
                letterSpacing: 2.5,
                padding: "8px 16px 8px 13px",
                borderRadius: 9999,
                background: sold ? "#334155" : "#10B981",
                color: sold ? "#E2E8F0" : "#03251A",
              }}
            >
              <Ico n="_tag" size={18} color={sold ? "#E2E8F0" : "#03251A"} sw={2.6} />
              <div style={{ display: "flex", marginLeft: 7 }}>{sold ? SALE_OUTCOME_LABEL[listing.saleOutcome ?? "no_longer_available"].toUpperCase() : "FOR SALE"}</div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", marginTop: 40 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 50, height: 50, borderRadius: 14, background: `${accent}2E`, border: `1.5px solid ${accent}66` }}>
              <Ico n={catIcon} size={26} color={tint(accent)} sw={2.2} />
            </div>
            <div style={{ display: "flex", marginLeft: 14, fontSize: 25, fontWeight: 500, color: "#E2E8F0" }}>{category}</div>
            {listing.isVerified ? (
              <div style={{ display: "flex", alignItems: "center", marginLeft: 16, padding: "6px 14px 6px 10px", borderRadius: 9999, background: "rgba(52,211,153,0.13)", color: GREEN, fontSize: 19, fontWeight: 700 }}>
                <Ico n="_verified" size={20} color={GREEN} sw={2.4} />
                <div style={{ display: "flex", marginLeft: 6 }}>Verified</div>
              </div>
            ) : null}
          </div>

          <div style={{ display: "flex", marginTop: 20, fontSize: titleSize, fontWeight: 900, lineHeight: 1.08, letterSpacing: -1.5 }}>{title}</div>
          {teaser ? <div style={{ display: "flex", marginTop: 16, fontSize: 23, lineHeight: 1.4, color: "#A5B4C8", maxWidth: 590 }}>{teaser}</div> : null}

          <div style={{ display: "flex", alignItems: "center", marginTop: "auto", fontSize: 20, color: "#A5B4C8" }}>
            <Ico n="_shield" size={22} color={GREEN} sw={2.2} />
            <div style={{ display: "flex", marginLeft: 10 }}>Secure payment by Stripe, Escrow.com and SSLCommerz</div>
          </div>
        </div>

        {/* right: price card */}
        <div style={{ display: "flex", flexDirection: "column", position: "absolute", right: 56, top: 60, bottom: 60, width: 404, borderRadius: 28, background: "white", color: INK, padding: "32px 32px 28px", boxShadow: "0 30px 80px rgba(0,0,0,0.5)" }}>
          {/* Dec 23, 2026: no price on the share image ("price kom beshi kore"),
              buyers see the current price on the listing page. */}
          <div style={{ display: "flex", fontSize: 16, fontWeight: 700, letterSpacing: 2.2, color: "#64748B" }}>AT A GLANCE</div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 14 }}>
            {rows.slice(0, 5).map((r) => (
              <div key={r.label} style={{ display: "flex", alignItems: "center", padding: "17px 0", borderTop: "1.5px solid #EEF2F6" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 36, height: 36, borderRadius: 10, background: "#F1F5F9" }}>
                  <Ico n={r.icon} size={20} color={r.color && r.color !== INK ? r.color : "#475569"} sw={2.2} />
                </div>
                <div style={{ display: "flex", marginLeft: 12, fontSize: 21, color: "#475569" }}>{r.label}</div>
                <div style={{ display: "flex", marginLeft: "auto", fontSize: 24, fontWeight: 700, color: r.color ?? INK }}>{r.value}</div>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", marginTop: "auto", alignItems: "center", justifyContent: "center", height: 60, borderRadius: 16, backgroundImage: "linear-gradient(90deg, #10B981, #059669)", color: "white", fontSize: 22, fontWeight: 700 }}>
            See price &amp; details
            <div style={{ display: "flex", marginLeft: 10 }}>
              <Ico n="_arrow" size={24} color="white" sw={2.6} />
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}

function Ico({ n, size, color, sw }: { n: string; size: number; color: string; sw: number }) {
  const node = OG_ICONS[n] ?? [];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {node.map(([tag, attrs], i) => createElement(tag, { key: i, ...attrs }))}
    </svg>
  );
}

// Lighter version of a category accent so the icon reads on navy.
function tint(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * 0.45);
  const r = mix((n >> 16) & 255), g = mix((n >> 8) & 255), b = mix(n & 255);
  return `rgb(${r},${g},${b})`;
}
