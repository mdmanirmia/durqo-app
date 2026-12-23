import { ImageResponse } from "next/og";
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
// its real listing data (title, category, price, income), instead of the
// one generic Durqo picture. Only figures the seller entered are shown.

export const alt = "Business for sale on Durqo";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
// Rebuild at most hourly so price or income edits show up on new shares.
export const revalidate = 3600;

const NAVY = "#0B1324";
const GREEN = "#34D399";
const MUTED = "#94A3B8";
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

  const original = listing.price;
  const asking = listing.discountedPrice ?? listing.price;
  const discounted = listing.discountedPrice != null && listing.discountedPrice < listing.price && listing.price > 0;
  const savePct = discounted ? Math.round((1 - (listing.discountedPrice as number) / original) * 100) : 0;
  const revenue = listing.quickStats.monthly_income as number | undefined;
  const expenseTotal = listing.monthlyExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const profit = revenue !== undefined ? (listing.monthlyExpenses.length > 0 ? revenue - expenseTotal : revenue) : undefined;
  const preRevenue = revenue === 0 || (revenue === undefined && listing.monthlyExpenses.length === 0);
  const age = ageText(listing.businessAgeYears);

  type Row = { label: string; value: string; color?: string };
  const rows: Row[] = [];
  if (preRevenue) rows.push({ label: "Income", value: "Pre-revenue" });
  else {
    if (revenue !== undefined) rows.push({ label: "Revenue / mo", value: fmtUSD(revenue) });
    if (profit !== undefined)
      rows.push(profit < 0 ? { label: "Loss / mo", value: `-${fmtUSD(-profit)}`, color: "#DC2626" } : { label: "Profit / mo", value: fmtUSD(profit), color: profit > 0 ? "#059669" : INK });
  }
  if (age) rows.push({ label: "Business age", value: age });
  // Keep the price card full even when the seller shared few numbers.
  const loc = listing.location ? formatLocation(listing.location) : "";
  if (rows.length < 4 && loc && loc.length <= 18) rows.push({ label: "Location", value: loc });
  if (rows.length < 4 && listing.createdAt) {
    const d = new Date(listing.createdAt);
    if (!Number.isNaN(d.getTime())) rows.push({ label: "Listed", value: d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }) });
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          fontFamily: "Roboto",
          color: "white",
          position: "relative",
          backgroundColor: NAVY,
          backgroundImage: "radial-gradient(circle at 78% 18%, rgba(52,211,153,0.22) 0%, rgba(11,19,36,0) 46%), radial-gradient(circle at 8% 100%, rgba(37,99,235,0.18) 0%, rgba(11,19,36,0) 40%)",
        }}
      >
        {/* fine dot texture */}
        <div style={{ position: "absolute", inset: 0, display: "flex", backgroundImage: "radial-gradient(rgba(255,255,255,0.07) 1.5px, transparent 1.5px)", backgroundSize: "28px 28px" }} />
        {/* brand line on top */}
        <div style={{ position: "absolute", left: 0, top: 0, width: 1200, height: 8, display: "flex", backgroundImage: `linear-gradient(90deg, ${GREEN}, #2DD4BF 50%, ${accent})` }} />

        {/* left column */}
        <div style={{ display: "flex", flexDirection: "column", width: 700, padding: "58px 0 50px 64px" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <div style={{ display: "flex", fontSize: 42, fontWeight: 900, letterSpacing: -1 }}>
              durqo<span style={{ color: GREEN }}>.</span>
            </div>
            <div
              style={{
                display: "flex",
                marginLeft: 22,
                fontSize: 18,
                fontWeight: 700,
                letterSpacing: 2.5,
                padding: "8px 16px",
                borderRadius: 9999,
                background: sold ? "#334155" : "rgba(52,211,153,0.14)",
                color: sold ? "#E2E8F0" : GREEN,
                border: sold ? "1.5px solid #475569" : "1.5px solid rgba(52,211,153,0.5)",
              }}
            >
              {sold ? "SOLD" : "FOR SALE"}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", marginTop: 44, fontSize: 24, fontWeight: 500 }}>
            <div style={{ display: "flex", width: 12, height: 12, borderRadius: 9999, background: accent, marginRight: 12, boxShadow: `0 0 0 5px ${accent}33` }} />
            <div style={{ display: "flex", color: "#E2E8F0" }}>{category}</div>
            {listing.isVerified ? (
              <div style={{ display: "flex", alignItems: "center", marginLeft: 18, color: GREEN }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={GREEN} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 6 }}>
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                Verified
              </div>
            ) : null}
          </div>

          <div style={{ display: "flex", marginTop: 16, fontSize: titleSize, fontWeight: 900, lineHeight: 1.08, letterSpacing: -1.5 }}>{title}</div>
          {teaser ? <div style={{ display: "flex", marginTop: 18, fontSize: 23, lineHeight: 1.4, color: MUTED, maxWidth: 600 }}>{teaser}</div> : null}

          <div style={{ display: "flex", alignItems: "center", marginTop: "auto", fontSize: 20, color: MUTED }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={GREEN} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 10 }}>
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            Secure payment by card, bKash or Escrow.com
          </div>
        </div>

        {/* right: price card */}
        <div style={{ display: "flex", flexDirection: "column", position: "absolute", right: 56, top: 64, bottom: 64, width: 400, borderRadius: 28, background: "white", color: INK, padding: "34px 34px 30px", boxShadow: "0 30px 80px rgba(0,0,0,0.45)" }}>
          <div style={{ display: "flex", fontSize: 17, fontWeight: 700, letterSpacing: 2, color: "#64748B" }}>ASKING PRICE</div>
          <div style={{ display: "flex", alignItems: "baseline", marginTop: 6 }}>
            <div style={{ display: "flex", fontSize: asking >= 1_000_000 ? 52 : 62, fontWeight: 900, letterSpacing: -2 }}>{asking > 0 ? fmtUSD(asking) : "Make an offer"}</div>
          </div>
          {discounted ? (
            <div style={{ display: "flex", alignItems: "center", marginTop: 4 }}>
              <div style={{ display: "flex", fontSize: 22, color: "#94A3B8", textDecoration: "line-through" }}>{fmtUSD(original)}</div>
              <div style={{ display: "flex", marginLeft: 12, fontSize: 17, fontWeight: 700, color: "#B45309", background: "#FEF3C7", padding: "4px 10px", borderRadius: 9999 }}>Save {savePct}%</div>
            </div>
          ) : null}

          <div style={{ display: "flex", flexDirection: "column", marginTop: 22, borderTop: "1.5px solid #E5E7EB" }}>
            {rows.map((r) => (
              <div key={r.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "15px 0", borderBottom: "1.5px solid #F1F5F9" }}>
                <div style={{ display: "flex", fontSize: 22, color: "#475569" }}>{r.label}</div>
                <div style={{ display: "flex", fontSize: 26, fontWeight: 700, color: r.color ?? INK }}>{r.value}</div>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", marginTop: "auto", alignItems: "center", justifyContent: "center", height: 62, borderRadius: 16, background: NAVY, color: "white", fontSize: 22, fontWeight: 700 }}>
            View details on durqo.com
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={GREEN} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: 10 }}>
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
