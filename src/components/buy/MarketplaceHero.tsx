import { ShieldCheck, LineChart, Users } from "lucide-react";
import Container from "@/components/ui/Container";
import MarketplaceSearchBox from "./MarketplaceSearchBox";

const TRUST_POINTS = [
  { icon: ShieldCheck, label: "Verified listings" },
  { icon: LineChart, label: "Clear performance data" },
  { icon: Users, label: "Direct seller contact" },
];

// Compact navy marketplace hero (Section 4). Deliberately shorter than the
// homepage/sell-page heroes — this page's job is search + browse, not a
// pitch — matching the mockup's compact treatment.
//
// Sep 8, 2026 (technical SEO pass): `headingLevel` lets the new per-category
// pages (/buy/[category]) reuse this exact hero — unchanged pixel-for-pixel
// — while demoting its heading to h2, since those pages render their own
// category-specific h1 below the hero (one h1 per page). /buy itself never
// passes this prop, so its output is byte-identical to before.
export default function MarketplaceHero({ headingLevel = "h1" }: { headingLevel?: "h1" | "h2" }) {
  const Heading = headingLevel;
  return (
    <section className="border-b border-rule bg-brand-strong py-10 sm:py-12">
      <Container>
        <div className="mx-auto max-w-[760px] text-center">
          {/* Dec 17, 2026 ("marketplace likhata dorkar nei"): no "Marketplace"
              eyebrow pill above the headline. */}
          <Heading className="text-3xl leading-[1.15] text-white sm:text-4xl">Find a business worth building on.</Heading>
          <p className="mx-auto mt-3 max-w-[56ch] text-center text-[0.95rem] leading-relaxed text-white/70">
            Explore verified digital businesses and compare their performance, pricing and operating history.
          </p>

          <div className="mt-6">
            <MarketplaceSearchBox />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-7 gap-y-2.5">
            {TRUST_POINTS.map(({ icon: Icon, label }) => (
              <span key={label} className="flex items-center gap-1.5 text-xs font-medium text-white/70">
                <Icon size={14} className="text-brand" />
                {label}
              </span>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}
