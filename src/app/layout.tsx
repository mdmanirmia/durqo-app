import type { Metadata } from "next";
import ReferralClaimer from "@/components/referrals/ReferralClaimer";
import ReferralVisitTracker from "@/components/referrals/ReferralVisitTracker";
import { GoogleAnalytics, GoogleTagManager } from "@next/third-parties/google";

// Self-hosted fonts (bundled via npm, no runtime fetch to Google's CDN needed).
// Dec 8, 2026 ("ei website er text style and font use koro amar website
// sob jaigai: flippa.com"): Montserrat everywhere, like Flippa.
// Dec 23, 2026 ("oder font ta nao", Acquire.com's listing pages): Roboto
// everywhere. Montserrat stays installed as a fallback only.
import "@fontsource-variable/roboto";
import "@fontsource-variable/montserrat";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/inter/800.css";
import "@fontsource/public-sans/400.css";
import "@fontsource/public-sans/500.css";
import "@fontsource/public-sans/600.css";
import "@fontsource/public-sans/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";

import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ScrollRevealInit from "@/components/ScrollReveal";
import ActivityTracker from "@/components/ActivityTracker";
import { Suspense } from "react";

// Sep 6, 2026: title/description/OG copy rewritten to drop unsupported
// claims ("verified marketplace", implied escrow/expert-vetting) and use
// "reviewed" for the real, described listing-review process rather than
// "verified" (reserved for actual completed seller identity checks) —
// consistent with the homepage's own accuracy pass the same day.
//
// Sep 8, 2026 (technical SEO pass): this object is now the *site-wide
// fallback* only — every indexable route below sets its own explicit
// `metadata`/`generateMetadata` with a complete title (every one of them
// already ends in "| Durqo" itself, per the spec's exact title strings),
// so nothing here actually gets inherited by a real page today. It still
// matters for any future route that forgets to set its own metadata, so
// it stays accurate and complete rather than being deleted.
//
// Deliberately NOT using a `title.template` here: Next.js applies a
// parent's template to every child page's plain-string title, and since
// this app's own page titles already include their own "| Durqo" suffix
// (matching the spec's exact strings), a template would double it into
// "... | Durqo | Durqo" — caught during this pass's own build-and-curl
// verification and fixed by dropping the template rather than rewriting
// every page's title.
//
// `metadataBase` makes every page's relative OG/Twitter image URLs
// resolve to an absolute `https://www.durqo.com/...` URL instead of a
// relative one search engines and social crawlers can't use. `icons`/
// `manifest` are read on every page since Next merges those two fields
// from the nearest ancestor that sets them.
export const metadata: Metadata = {
  metadataBase: new URL("https://www.durqo.com"),
  title: "Durqo – Marketplace to Buy and Sell Online Businesses",
  description:
    "Discover reviewed websites, SaaS products, apps, e-commerce brands and other digital businesses for sale, or list your business on Durqo.",
  robots: { index: true, follow: true },
  icons: {
    icon: [
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/manifest.webmanifest",
  // Sep 9, 2026: Google Search Console ownership verification (HTML tag
  // method) — like `icons`/`manifest` above, `verification` isn't set by
  // any individual page's own metadata, so it's inherited site-wide from
  // here. Do not remove: GSC re-checks this tag to keep the property
  // verified, even after the initial verification succeeds.
  verification: {
    google: "wUIyprtmUX1oDC3jT6cHMZMLuI6t5Dy-XJDCpCSUCtg",
  },
  openGraph: {
    type: "website",
    siteName: "Durqo",
    title: "Buy What's Already Working | Durqo",
    description: "Explore reviewed digital businesses with clear performance data, or list your own business for sale.",
    images: [
      {
        url: "/og/durqo-home.jpg",
        width: 1200,
        height: 630,
        alt: "Durqo marketplace for buying and selling digital businesses",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Buy What's Already Working | Durqo",
    description: "Explore reviewed digital businesses with clear performance data, or list your own business for sale.",
    images: ["/og/durqo-home.jpg"],
  },
};

// Sep 16, 2026: GA4 wired up via @next/third-parties/google's <GoogleAnalytics>
// component — Next's own recommended way to load gtag.js (see
// node_modules/next/dist/docs/01-app/02-guides/third-party-libraries.md),
// rather than hand-rolling the <script> snippet with next/script. Gated
// behind NEXT_PUBLIC_GA_ID (set in Vercel -> Environment Variables) instead
// of hardcoding the measurement ID in source, matching every other
// integration in this app (Stripe, SSLCommerz, Escrow.com, Resend all read
// their config from env vars, never a literal in code). Leaving it unset
// simply skips loading GA — same guarded-optional pattern as
// RESEND_API_KEY in src/lib/email.ts. NEXT_PUBLIC_* vars are baked in at
// build time, so changing this value requires a redeploy, not just a
// dashboard save.
// Test environment: no analytics, so tests never mix into real reports.
const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_DURQO_ENV === "test" ? undefined : process.env.NEXT_PUBLIC_GA_ID;

// Sep 15, 2026: Google Tag Manager, added to drive the Meta (Facebook)
// Pixel + future conversion tags from GTM's own console instead of hand-
// wiring each third-party pixel into this file. Same guarded-optional,
// env-var-gated pattern as GA_MEASUREMENT_ID above — NEXT_PUBLIC_GTM_ID
// isn't a secret (GTM container IDs are always visible in page source),
// it's just kept out of source for the same consistency reason GA's ID
// is: every tracking/integration ID in this app comes from an env var,
// never a literal in code, so swapping environments or pausing tracking
// never needs a code change. Uses @next/third-parties' own
// <GoogleTagManager> component (see
// node_modules/next/dist/docs/01-app/02-guides/third-party-libraries.md)
// rather than hand-rolling the <script> snippet, matching how GA4 is
// wired up two lines below. That component only injects the <head>-side
// script pair — GTM's <noscript><iframe> fallback for JS-disabled
// browsers isn't part of it, so it's added by hand as the very first
// element inside <body>, exactly where Google's own installation
// instructions place it.
const GTM_ID = process.env.NEXT_PUBLIC_DURQO_ENV === "test" ? undefined : process.env.NEXT_PUBLIC_GTM_ID;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      {GTM_ID && <GoogleTagManager gtmId={GTM_ID} />}
      <body className="antialiased">
        {GTM_ID && (
          <noscript>
            <iframe
              src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
              height="0"
              width="0"
              style={{ display: "none", visibility: "hidden" }}
            />
          </noscript>
        )}
        <ScrollRevealInit />
        {/* Dec 20, 2026: signed-in page/active-time tracking for Admin > Analytics. */}
        <Suspense fallback={null}>
          <ActivityTracker />
        </Suspense>
        {/* Test environment (26 Dec 2026): unmistakable on every page. */}
        {process.env.NEXT_PUBLIC_DURQO_ENV === "test" && (
          <div className="bg-amber-400 px-4 py-1.5 text-center text-xs font-semibold text-amber-950">
            TEST ENVIRONMENT: separate test database. Payments are test mode and every email goes only to the owner.
          </div>
        )}
        <Header />
        {children}
        {/* Dec 21, 2026: links new accounts to a Refer & Earn referrer. */}
        <ReferralClaimer />
        <ReferralVisitTracker />
        <Footer />
        {/* Durqo Assistant turned off Dec 23, 2026 (keyword matching missed too many questions). Code kept in src/components/assistant; re-add <DurqoAssistant /> here to bring it back. */}
        {GA_MEASUREMENT_ID && <GoogleAnalytics gaId={GA_MEASUREMENT_ID} />}
      </body>
    </html>
  );
}
