import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getListingBySlug } from "@/lib/data/listings.server";
import { CATEGORY_MAP } from "@/lib/categories";
import { fmtUSD } from "@/lib/format";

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
const NAVY_2 = "#14213D";
const GREEN = "#34D399";
const MUTED = "#94A3B8";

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
  const title = shortTitle(listing.title);
  const titleSize = title.length <= 34 ? 68 : title.length <= 60 ? 56 : 46;
  const sold = listing.rawStatus === "sold";

  const asking = listing.discountedPrice ?? listing.price;
  const revenue = listing.quickStats.monthly_income as number | undefined;
  const expenseTotal = listing.monthlyExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const profit = revenue !== undefined ? (listing.monthlyExpenses.length > 0 ? revenue - expenseTotal : revenue) : undefined;
  const preRevenue = revenue === 0 || (revenue === undefined && listing.monthlyExpenses.length === 0);
  const age = ageText(listing.businessAgeYears);

  type Tile = { label: string; value: string; color?: string; sub?: string };
  const tiles: Tile[] = [];
  if (asking != null && asking > 0) {
    tiles.push({
      label: "Asking price",
      value: fmtUSD(asking),
      sub: listing.discountedPrice != null && listing.discountedPrice < listing.price ? fmtUSD(listing.price) : undefined,
    });
  }
  if (preRevenue) {
    tiles.push({ label: "Income", value: "Pre-revenue" });
  } else {
    if (revenue !== undefined) tiles.push({ label: "Revenue / mo", value: fmtUSD(revenue) });
    if (profit !== undefined) {
      tiles.push(
        profit < 0
          ? { label: "Loss / mo", value: `-${fmtUSD(-profit)}`, color: "#F87171" }
          : { label: "Profit / mo", value: fmtUSD(profit), color: profit > 0 ? GREEN : "white" },
      );
    }
  }
  if (age && tiles.length < 4) tiles.push({ label: "Age", value: age });

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: NAVY, fontFamily: "Roboto", color: "white", position: "relative", padding: "56px 64px" }}>
        {/* soft background shape, same as the site-wide share image */}
        <div style={{ position: "absolute", right: -220, top: 150, width: 720, height: 720, borderRadius: 9999, background: NAVY_2, opacity: 0.75, display: "flex" }} />

        {/* top row */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 900, letterSpacing: -1 }}>
            durqo<span style={{ color: GREEN }}>.</span>
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: 2,
              padding: "10px 22px",
              borderRadius: 9999,
              background: sold ? "#334155" : "rgba(52,211,153,0.14)",
              color: sold ? "#E2E8F0" : GREEN,
              border: sold ? "2px solid #475569" : "2px solid rgba(52,211,153,0.45)",
            }}
          >
            {sold ? "SOLD" : "FOR SALE"}
          </div>
        </div>

        {/* category + verified */}
        <div style={{ display: "flex", alignItems: "center", marginTop: 46, fontSize: 26, fontWeight: 500, color: MUTED }}>
          <div style={{ display: "flex", color: "#E2E8F0" }}>{category}</div>
          {listing.isVerified ? (
            <div style={{ display: "flex", alignItems: "center" }}>
              <div style={{ display: "flex", margin: "0 14px" }}>•</div>
              <div style={{ display: "flex", alignItems: "center", color: GREEN }}>
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={GREEN} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 8 }}>
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                Verified
              </div>
            </div>
          ) : null}
        </div>

        {/* title */}
        <div style={{ display: "flex", marginTop: 14, fontSize: titleSize, fontWeight: 700, lineHeight: 1.12, letterSpacing: -1, maxWidth: 1060 }}>{title}</div>

        {/* metrics */}
        <div style={{ display: "flex", marginTop: "auto", gap: 18 }}>
          {tiles.map((t) => (
            <div
              key={t.label}
              style={{
                display: "flex",
                flexDirection: "column",
                padding: "20px 26px",
                borderRadius: 18,
                background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.10)",
                minWidth: 220,
              }}
            >
              <div style={{ display: "flex", fontSize: 19, fontWeight: 500, color: MUTED, letterSpacing: 1.5, textTransform: "uppercase" }}>{t.label}</div>
              <div style={{ display: "flex", alignItems: "baseline", marginTop: 6 }}>
                <div style={{ display: "flex", fontSize: 40, fontWeight: 700, color: t.color ?? "white" }}>{t.value}</div>
                {t.sub ? <div style={{ display: "flex", fontSize: 22, color: MUTED, marginLeft: 12, textDecoration: "line-through" }}>{t.sub}</div> : null}
              </div>
            </div>
          ))}
        </div>

        {/* footer */}
        <div style={{ display: "flex", marginTop: 26, fontSize: 22, color: MUTED }}>Buy and sell digital businesses safely · durqo.com</div>
      </div>
    ),
    { ...size, fonts },
  );
}
