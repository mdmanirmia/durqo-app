// Category landing-page SEO copy (Dec 23, 2026).
//
// Modelled on how Flippa's /buy/social-media/youtube ranks for "youtube
// channel for sale": a keyword-first <title> ("YouTube Channels for Sale |
// Buy a ..."), a meta description that leads with the search phrase, an
// H1 matching it, a short intro, and real on-page text + FAQs below the
// listings so the page is more than a grid of cards.
//
// Every claim here matches live Durqo behaviour (payment rails in
// src/lib/stripe.ts / sslcommerz.ts / escrow.ts, Transfer Room with a
// 7-day inspection, no buyer marketplace fee, YouTube Data API channel
// stats). No stats, ratings or guarantees are invented.

import { CATEGORY_MAP } from "@/lib/categories";

export type CategoryFaq = { q: string; a: string };

export type CategorySeo = {
  title: string; // full <title>, already ends in "| Durqo"
  description: string; // meta description, ~150–160 chars
  h1: string;
  intro: string; // 1–2 sentences under the H1
  aboutHeading: string;
  about: string[]; // paragraphs below the listings
  faqs: CategoryFaq[];
};

const PAY_FAQ: CategoryFaq = {
  q: "How can I pay?",
  a: "You can pay by card through Stripe, in BDT with bKash, Nagad, Rocket or bank through SSLCommerz, or through Escrow.com, an independent escrow provider. Durqo does not charge buyers a marketplace fee.",
};

const SAFE_FAQ: CategoryFaq = {
  q: "What happens after I pay?",
  a: "Your order gets its own Transfer Room. The seller hands over the agreed assets there, you have 7 days to check everything, and the seller is paid only after you approve the transfer. If something doesn't match the listing, report an issue and the payment stays held while Durqo reviews it.",
};

const SELL_FAQ = (thing: string): CategoryFaq => ({
  q: `Can I sell my ${thing} on Durqo?`,
  a: `Yes. Create a free listing, add your numbers and proof, and Durqo reviews it before it goes live. You only pay a success fee when your ${thing} sells.`,
});

const SEO: Record<string, CategorySeo> = {
  "youtube-channels": {
    title: "YouTube Channels for Sale | Buy a Monetized YouTube Channel | Durqo",
    description:
      "YouTube channels for sale with live subscriber, view and video stats pulled from YouTube. Buy a monetized YouTube channel safely, pay by card, bKash or Escrow.com.",
    h1: "YouTube Channels for Sale",
    intro:
      "Buy a YouTube channel with an existing audience. Every listing is reviewed before it goes live, and channel stats come straight from YouTube.",
    aboutHeading: "Buying a YouTube channel on Durqo",
    about: [
      "Growing a YouTube channel from zero takes years. Buying an established channel gives you its subscribers, its library of videos and, where the seller has it, its existing AdSense or sponsorship income from day one.",
      "Each YouTube listing on Durqo shows Channel Analytics fetched from the YouTube Data API: subscribers, total views, number of videos and channel age, plus the seller's top-performing videos and any copyright notes. Sellers who connect their channel get a Connected badge, so you know the numbers weren't typed in by hand.",
      "Before you buy, check the niche, how recent the views are, whether the channel is monetized, and ask the seller anything in the listing's comments or by message.",
    ],
    faqs: [
      {
        q: "Can a YouTube channel be transferred to a new owner?",
        a: "Yes. A channel on a Brand Account is moved by adding the buyer as an owner and then making them the Primary Owner. Check the channel's monetization status and YouTube's own policies before you buy.",
      },
      {
        q: "Where do the channel stats come from?",
        a: "Subscribers, total views, video count and channel age on a YouTube listing are fetched from the YouTube Data API, not typed in by the seller. A Connected badge shows when the seller has linked the channel.",
      },
      {
        q: "How is a YouTube channel transferred to me?",
        a: "After payment, the seller adds you to the channel's Brand Account in the Transfer Room. Once you are confirmed as Primary Owner and have checked the channel, you approve the transfer and the seller is paid.",
      },
      PAY_FAQ,
      SAFE_FAQ,
      SELL_FAQ("YouTube channel"),
    ],
  },
  websites: {
    title: "Websites for Sale | Buy an Established Website or Blog | Durqo",
    description:
      "Websites for sale with income, traffic and authority figures on every listing. Buy an established website or blog and pay by card, bKash, Nagad, Rocket or Escrow.com.",
    h1: "Websites for Sale",
    intro: "Buy an established website or blog that already has content, traffic and income, instead of starting from scratch.",
    aboutHeading: "Buying a website on Durqo",
    about: [
      "An established website comes with indexed pages, search traffic and, often, an income stream from ads, affiliate links or its own products. Buying one skips the slow first year of building and ranking.",
      "Website listings on Durqo show monthly income and views, authority score, indexed pages and articles posted, and many sellers connect Google Analytics so traffic is shown live on the listing.",
      "Check where the traffic comes from, how the site earns, what is included in the sale and how much work it needs each month, and ask the seller before you pay.",
    ],
    faqs: [
      {
        q: "What should I check before buying a website?",
        a: "Review the income and traffic evidence, any connected Google Analytics data, the authority score and indexed pages, the seller's verification status, and the questions other buyers have asked in the comments.",
      },
      PAY_FAQ,
      SAFE_FAQ,
      SELL_FAQ("website"),
    ],
  },
  saas: {
    title: "SaaS Businesses for Sale | Buy a SaaS Startup | Durqo",
    description:
      "SaaS businesses and software startups for sale. Compare revenue, users and asking prices, then buy safely by card, bKash, Nagad, Rocket or Escrow.com on Durqo.",
    h1: "SaaS Businesses for Sale",
    intro: "Buy a SaaS product or software startup with working code, customers and a revenue model already in place.",
    aboutHeading: "Buying a SaaS business on Durqo",
    about: [
      "Buying a SaaS business gives you a working product, its codebase and its customers, so you can focus on growth rather than the first build.",
      "Each listing shows the seller's revenue and expense figures, what the product does, how it earns and exactly what is included: source code, domain, hosting and accounts.",
      "Ask for a demo, check the tech stack and running costs, and confirm what support the seller offers after the handover.",
    ],
    faqs: [PAY_FAQ, SAFE_FAQ, SELL_FAQ("SaaS business")],
  },
  "e-commerce": {
    title: "E-commerce Stores for Sale | Buy an Online Store | Durqo",
    description:
      "E-commerce stores and online shops for sale. Compare sales, profit and asking prices, then buy an online store safely with card, bKash, Nagad, Rocket or Escrow.com.",
    h1: "E-commerce Stores for Sale",
    intro: "Buy an online store with products, suppliers and customers already in place.",
    aboutHeading: "Buying an e-commerce store on Durqo",
    about: [
      "An established online store comes with a brand, product listings, supplier relationships and order history, so you can start selling from the first day.",
      "Listings show the seller's revenue and profit figures and what is included in the sale, such as the domain, store platform, stock and social accounts.",
      "Check the suppliers, margins, return rates and where customers come from before you buy.",
    ],
    faqs: [PAY_FAQ, SAFE_FAQ, SELL_FAQ("online store")],
  },
  "social-media-accounts": {
    title: "Social Media Accounts for Sale | Buy Instagram & Facebook Pages | Durqo",
    description:
      "Social media accounts and pages for sale. Compare followers, engagement and asking prices, then buy safely with card, bKash, Nagad, Rocket or Escrow.com on Durqo.",
    h1: "Social Media Accounts for Sale",
    intro: "Buy a social media page or account with an audience that's already built.",
    aboutHeading: "Buying a social media account on Durqo",
    about: [
      "A page with an engaged audience can drive sales, sponsorships and traffic straight away. Buying one saves the months it takes to build a following.",
      "Listings show the platform, follower count, how the account earns and what is handed over. Check engagement on recent posts, not only follower numbers, and read each platform's rules before you buy.",
    ],
    faqs: [PAY_FAQ, SAFE_FAQ, SELL_FAQ("social media account")],
  },
  "apps-tools": {
    title: "Apps for Sale | Buy Android & iOS Apps | Durqo",
    description:
      "Android and iOS apps for sale. Compare downloads, revenue and asking prices, then buy an app with its source code safely on Durqo by card, bKash or Escrow.com.",
    h1: "Android & iOS Apps for Sale",
    intro: "Buy a published Android or iOS app with its source code, store listing and users.",
    aboutHeading: "Buying an app on Durqo",
    about: [
      "A live app comes with its store listing, reviews and user base. Listings show how the app earns and what is included, such as source code, developer accounts and backend.",
      "Check the app's ratings, active users, running costs and how the developer account will be transferred before you buy.",
    ],
    faqs: [PAY_FAQ, SAFE_FAQ, SELL_FAQ("app")],
  },
  "ai-apps-tools": {
    title: "AI Apps & Tools for Sale | Buy an AI Business | Durqo",
    description:
      "AI apps, tools and startups for sale. Compare revenue, users and asking prices, then buy an AI business safely on Durqo with card, bKash, Nagad, Rocket or Escrow.com.",
    h1: "AI Apps & Tools for Sale",
    intro: "Buy an AI product, tool or prompt-based business that's already built.",
    aboutHeading: "Buying an AI app or tool on Durqo",
    about: [
      "AI tools move fast, and buying a working one gets you to market straight away. Listings show what the tool does, how it earns, and what is included in the sale.",
      "Check which AI APIs it depends on and what they cost each month, and confirm the code and accounts you will receive.",
    ],
    faqs: [PAY_FAQ, SAFE_FAQ, SELL_FAQ("AI tool")],
  },
  domains: {
    title: "Domains for Sale | Buy a Premium Domain Name | Durqo",
    description:
      "Domain names for sale. Find a brandable or premium domain, compare asking prices and buy it safely on Durqo with card, bKash, Nagad, Rocket or Escrow.com.",
    h1: "Domains for Sale",
    intro: "Buy a brandable or premium domain name for your next project.",
    aboutHeading: "Buying a domain on Durqo",
    about: [
      "A good domain is short, easy to remember and fits your brand. Listings show the domain, its age and any traffic or history it brings.",
      "After payment, the seller moves the domain to your registrar account in the Transfer Room, and you approve once it's in your control.",
    ],
    faqs: [PAY_FAQ, SAFE_FAQ, SELL_FAQ("domain")],
  },
};

export function categorySeo(slug: string): CategorySeo | null {
  const known = SEO[slug];
  if (known) return known;
  const c = CATEGORY_MAP[slug];
  if (!c) return null;
  const lower = c.name.toLowerCase();
  return {
    title: `${c.name} for Sale | Buy ${c.name} Online | Durqo`,
    description: `${c.name} for sale on Durqo. Compare real business details and asking prices, then buy safely by card, bKash, Nagad, Rocket or Escrow.com.`,
    h1: `${c.name} for Sale`,
    intro: `Browse ${lower} for sale. Every listing is reviewed before it goes live.`,
    aboutHeading: `Buying ${lower} on Durqo`,
    about: [
      `Each listing shows what the business does, how it earns, the seller's figures and exactly what is included in the sale. Ask the seller anything before you pay.`,
    ],
    faqs: [PAY_FAQ, SAFE_FAQ, SELL_FAQ(lower.replace(/s$/, ""))],
  };
}
