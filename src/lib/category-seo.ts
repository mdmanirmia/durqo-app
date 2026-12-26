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

// Descriptions follow Flippa's snippet shape: keyword first, what makes the
// listings trustworthy, how to pay, a short call to action. Kept to ~155
// characters so Google shows them whole.
const SEO: Record<string, CategorySeo> = {
  "youtube-channels": {
    title: "YouTube Channels for Sale | Buy a Monetized YouTube Channel | Durqo",
    description:
      "YouTube channels for sale with live subscriber and view stats from YouTube. Buy a monetized channel safely, pay by card, bKash or Escrow.com. Browse now.",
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
      "Websites for sale with income, traffic and authority figures on every listing. Buy an established website or blog safely, pay by card, bKash or Escrow.com.",
    h1: "Websites for Sale",
    intro: "Buy an established website or blog that already has content, traffic and income, instead of starting from scratch.",
    aboutHeading: "Buying a website on Durqo",
    about: [
      "An established website comes with indexed pages, search traffic and, often, an income stream from ads, affiliate links or its own products. Buying one skips the slow first year of building and ranking.",
      "Website listings on Durqo show monthly revenue and views, authority score, indexed pages and articles posted, and many sellers connect Google Analytics so traffic is shown live on the listing.",
      "Check where the traffic comes from, how the site earns, what is included in the sale and how much work it needs each month, and ask the seller before you pay.",
    ],
    faqs: [
      {
        q: "What should I check before buying a website?",
        a: "Review the income and traffic evidence, any connected Google Analytics data, the authority score and indexed pages, the seller's verification status, and the questions other buyers have asked in the comments.",
      },
      {
        q: "What do I get when I buy a website?",
        a: "Usually the domain, the site files or CMS login, content, and any accounts listed in the sale, such as hosting, email lists or affiliate accounts. Each listing says exactly what is included.",
      },
      PAY_FAQ,
      SAFE_FAQ,
      SELL_FAQ("website"),
    ],
  },
  "e-commerce": {
    title: "E-commerce Businesses for Sale | Buy an Online Store | Durqo",
    description:
      "E-commerce stores for sale with sales, traffic and what's included on every listing. Buy an online store safely and pay by card, bKash, Nagad or Escrow.com.",
    h1: "E-commerce Businesses for Sale",
    intro: "Buy an online store with products, suppliers and customers already in place.",
    aboutHeading: "Buying an e-commerce store on Durqo",
    about: [
      "An established online store comes with a brand, product listings, supplier relationships and order history, so you can start selling from the first day.",
      "Listings show the business type and location, monthly revenue and views, authority score and what is included in the sale, such as the domain, store platform, stock and social accounts.",
      "Check the suppliers, margins, return rates and where customers come from before you buy.",
    ],
    faqs: [
      {
        q: "Does stock come with the store?",
        a: "Only if the listing says so. Each e-commerce listing states what is included, such as the domain, store platform, product listings, supplier contacts, stock and social accounts.",
      },
      PAY_FAQ,
      SAFE_FAQ,
      SELL_FAQ("online store"),
    ],
  },
  "social-media-accounts": {
    title: "Social Media Accounts for Sale | Buy Instagram & TikTok | Durqo",
    description:
      "Social media accounts for sale: Instagram, TikTok, Facebook and X pages with real followings. Compare followers and price, then buy safely on Durqo.",
    h1: "Social Media Accounts for Sale",
    intro: "Buy an Instagram, TikTok, Facebook or X account with an audience that's already built.",
    aboutHeading: "Buying a social media account on Durqo",
    about: [
      "A page with an engaged audience can drive sales, sponsorships and traffic straight away. Buying one saves the months it takes to build a following.",
      "Listings show the platform, location, follower count, account age and how the account earns. Check engagement on recent posts, not only follower numbers, and read each platform's own rules before you buy.",
    ],
    faqs: [
      {
        q: "What should I look at besides followers?",
        a: "Look at likes and comments on recent posts, where the audience is based, the account's age and how it earns. A smaller account with strong engagement is often worth more than a large inactive one.",
      },
      PAY_FAQ,
      SAFE_FAQ,
      SELL_FAQ("social media account"),
    ],
  },
  saas: {
    title: "SaaS Businesses for Sale | Buy a SaaS Startup | Durqo",
    description:
      "SaaS businesses for sale with recurring revenue and active subscribers. Buy a SaaS startup with its code and customers. Pay by card, bKash or Escrow.com.",
    h1: "SaaS Businesses for Sale",
    intro: "Buy a SaaS product with working code, paying subscribers and recurring revenue already in place.",
    aboutHeading: "Buying a SaaS business on Durqo",
    about: [
      "Buying a SaaS business gives you a working product, its codebase and its customers, so you can focus on growth rather than the first build.",
      "Each listing shows monthly revenue, active subscribers and age, what the product does, how it earns and exactly what is included: source code, domain, hosting and accounts.",
      "Ask for a demo, check the tech stack and running costs, and confirm what support the seller offers after the handover.",
    ],
    faqs: [
      {
        q: "What should I check before buying a SaaS?",
        a: "Ask for a demo, check monthly recurring revenue and churn, the tech stack, hosting and API costs, and whether customer accounts and payment subscriptions can be moved to you.",
      },
      PAY_FAQ,
      SAFE_FAQ,
      SELL_FAQ("SaaS business"),
    ],
  },
  "ai-apps-tools": {
    title: "AI Apps & Tools for Sale | Buy an AI Business | Durqo",
    description:
      "AI apps and tools for sale, built on top of major AI models. Compare revenue, subscribers and price, then buy an AI business safely on Durqo. Browse now.",
    h1: "AI Apps & Tools for Sale",
    intro: "Buy an AI-powered app or tool that's already built, launched and earning.",
    aboutHeading: "Buying an AI app or tool on Durqo",
    about: [
      "AI tools move fast, and buying a working one gets you to market straight away. Listings show what the tool does, its business type, monthly revenue, active subscribers and what is included in the sale.",
      "Check which AI APIs it depends on and what they cost each month, and confirm the code, prompts and accounts you will receive.",
    ],
    faqs: [
      {
        q: "What should I check before buying an AI tool?",
        a: "Find out which AI models or APIs it uses, the monthly API cost against its income, whether the API keys and accounts transfer to you, and how much of the product is its own code.",
      },
      PAY_FAQ,
      SAFE_FAQ,
      SELL_FAQ("AI tool"),
    ],
  },
  "apps-tools": {
    title: "Apps for Sale | Buy Android & iOS Apps | Durqo",
    description:
      "Android and iOS apps for sale with downloads, ratings and reviews on every listing. Buy an app with its source code safely, pay by card, bKash or Escrow.com.",
    h1: "Android & iOS Apps for Sale",
    intro: "Buy a published Android or iOS app with its source code, store listing and users.",
    aboutHeading: "Buying an app on Durqo",
    about: [
      "A live app comes with its store listing, installs and reviews. Listings show the platform, total downloads, rating, number of reviews, store price and monthly revenue.",
      "Check active users, running costs and how the developer account or app will be transferred to you before you buy.",
    ],
    faqs: [
      {
        q: "How is an app transferred?",
        a: "Apps are usually moved with the app store's own transfer tool from the seller's developer account to yours, together with the source code and any backend accounts listed in the sale.",
      },
      PAY_FAQ,
      SAFE_FAQ,
      SELL_FAQ("app"),
    ],
  },
  "startup-business": {
    title: "Startups for Sale | Buy an Early-Stage Startup | Durqo",
    description:
      "Startups for sale with product, traction or a funding history. Compare funding stage, team size and price, then buy an early-stage startup safely on Durqo.",
    h1: "Startups for Sale",
    intro: "Buy an early-stage startup with a product, traction or a funding history.",
    aboutHeading: "Buying a startup on Durqo",
    about: [
      "Buying a startup gets you a team's work to date: the product, the brand, early users and the lessons already learned.",
      "Listings show location, funding stage and amount raised, monthly revenue, business type, team size and age, so you can compare opportunities side by side.",
      "Ask about the cap table, any investors, contracts and what happens to the team after the sale.",
    ],
    faqs: [
      {
        q: "What should I ask before buying a startup?",
        a: "Ask who owns the company and its IP, whether investors must approve the sale, which contracts and team members come with it, and what the monthly burn is.",
      },
      PAY_FAQ,
      SAFE_FAQ,
      SELL_FAQ("startup"),
    ],
  },
  "plugins-themes-extensions": {
    title: "Plugins, Themes & Extensions for Sale | Buy WordPress Plugins | Durqo",
    description:
      "WordPress plugins, themes and browser extensions for sale, with downloads, ratings and income on every listing. Buy one safely on Durqo. Browse now.",
    h1: "Plugins, Themes & Extensions for Sale",
    intro: "Buy a WordPress plugin, theme or browser extension with existing users.",
    aboutHeading: "Buying a plugin, theme or extension on Durqo",
    about: [
      "A plugin or extension with active installs can earn from upgrades, licences or support plans. Listings show total downloads, reviews, rating, age and monthly revenue.",
      "Check how often it is updated, compatibility with current versions and how the store listing will be moved to you.",
    ],
    faqs: [
      {
        q: "How is a plugin or extension transferred?",
        a: "The seller moves the store listing (WordPress.org, Chrome Web Store or a marketplace) to your account and hands over the source code, licence system and support channels listed in the sale.",
      },
      PAY_FAQ,
      SAFE_FAQ,
      SELL_FAQ("plugin"),
    ],
  },
  domains: {
    title: "Domains for Sale | Buy Aged & Brandable Domain Names | Durqo",
    description:
      "Aged and brandable domain names for sale, single or in bundles. See each domain's age, registrar and expiry, then buy safely on Durqo. Find yours today.",
    h1: "Domains for Sale",
    intro: "Buy an aged or brandable domain name, on its own or in a bundle.",
    aboutHeading: "Buying a domain on Durqo",
    about: [
      "A good domain is short, easy to remember and fits your brand. Domain listings show the domain's age, current registrar and expiry date.",
      "After payment, the seller moves the domain to your registrar account in the Transfer Room, and you approve once it's in your control.",
    ],
    faqs: [
      {
        q: "How is a domain transferred?",
        a: "The seller unlocks the domain and gives you the transfer code, or pushes it to your account at the same registrar. You approve in the Transfer Room once the domain shows in your account.",
      },
      PAY_FAQ,
      SAFE_FAQ,
      SELL_FAQ("domain"),
    ],
  },
  "amazon-stores-kdp": {
    title: "Amazon Stores & KDP for Sale | Buy an Amazon or KDP Business | Durqo",
    description:
      "Amazon storefronts and Kindle Direct Publishing catalogs for sale. Compare monthly revenue and location, then buy an Amazon or KDP business safely on Durqo.",
    h1: "Amazon Stores & KDP Businesses for Sale",
    intro: "Buy an Amazon storefront or a Kindle Direct Publishing book catalog that's already selling.",
    aboutHeading: "Buying an Amazon or KDP business on Durqo",
    about: [
      "An Amazon store comes with product listings, reviews and sales history. A KDP catalog comes with published books that keep earning royalties.",
      "Listings show location and monthly revenue and say exactly what is included. Check Amazon's rules on account and catalog transfers before you buy.",
    ],
    faqs: [
      {
        q: "Can an Amazon seller account or KDP catalog be transferred?",
        a: "Amazon has its own rules for this. Brands, listings and book rights are often moved rather than the account itself, so check what the seller is transferring and Amazon's current policy before you buy.",
      },
      PAY_FAQ,
      SAFE_FAQ,
      SELL_FAQ("Amazon business"),
    ],
  },
  "service-business": {
    title: "Service Businesses for Sale | Buy an Online Service Business | Durqo",
    description:
      "Service businesses for sale with active clients and recurring work. Compare income, clients and visitors, then buy an online service business safely on Durqo.",
    h1: "Service Businesses for Sale",
    intro: "Buy a client-service business with active clients and recurring engagements.",
    aboutHeading: "Buying a service business on Durqo",
    about: [
      "A service business comes with clients, processes and a reputation. Listings show location, monthly revenue, active clients, monthly visitors, age and domain authority.",
      "Ask how much of the work depends on the current owner, which contracts transfer, and what handover help the seller will give.",
    ],
    faqs: [
      {
        q: "Will the clients stay after I buy?",
        a: "That depends on the contracts and the handover. Ask how long clients have stayed, whether contracts can be assigned to you, and whether the seller will introduce you before they step away.",
      },
      PAY_FAQ,
      SAFE_FAQ,
      SELL_FAQ("service business"),
    ],
  },
  "digital-agencies": {
    title: "Digital Agencies for Sale | Buy a Marketing or Web Agency | Durqo",
    description:
      "Digital agencies for sale with active client rosters: marketing, SEO, design and web agencies. Compare income and clients, then buy an agency safely on Durqo.",
    h1: "Digital Agencies for Sale",
    intro: "Buy a marketing, SEO, design or web agency with an active client roster.",
    aboutHeading: "Buying a digital agency on Durqo",
    about: [
      "An agency comes with clients, a team or freelancer network, processes and a portfolio. Listings show location, monthly revenue, active clients, monthly visitors, age and domain authority.",
      "Check client concentration, contract terms and who does the work today before you buy.",
    ],
    faqs: [
      {
        q: "What should I check before buying an agency?",
        a: "Check how much income comes from the biggest clients, whether contracts transfer, who delivers the work, and what the seller will do during the handover.",
      },
      PAY_FAQ,
      SAFE_FAQ,
      SELL_FAQ("agency"),
    ],
  },
  games: {
    title: "Games for Sale | Buy Mobile, Web & Desktop Games | Durqo",
    description:
      "Mobile, web and desktop games for sale with downloads, ratings and income on every listing. Buy a game with its source code safely on Durqo. Browse now.",
    h1: "Games for Sale",
    intro: "Buy a mobile, web or desktop game with its source code and players.",
    aboutHeading: "Buying a game on Durqo",
    about: [
      "A published game comes with players, reviews and a store presence. Listings show total downloads, reviews, rating, age and monthly revenue.",
      "Check the engine and assets licences, how the game earns (ads, in-app purchases or sales) and how the store listing moves to you.",
    ],
    faqs: [
      {
        q: "Do game assets and licences transfer?",
        a: "Ask the seller. Some assets, sounds and engine plugins are licensed to the original developer and may need new licences. Each listing should say what is included.",
      },
      PAY_FAQ,
      SAFE_FAQ,
      SELL_FAQ("game"),
    ],
  },
  newsletters: {
    title: "Newsletters for Sale | Buy an Email Newsletter | Durqo",
    description:
      "Email newsletters for sale with subscribers, open rates and click rates on every listing. Buy a newsletter with its sponsor history safely on Durqo.",
    h1: "Newsletters for Sale",
    intro: "Buy an email newsletter with subscribers, open rates and a sponsor history.",
    aboutHeading: "Buying a newsletter on Durqo",
    about: [
      "A newsletter gives you a direct line to readers who chose to hear from you. Listings show subscribers, open rate, click-through rate, unsubscribe rate and monthly revenue.",
      "Check where subscribers came from, how engaged recent issues are and whether the email platform account moves with the sale.",
    ],
    faqs: [
      {
        q: "How is a newsletter transferred?",
        a: "The seller moves the email platform account (or exports the list to yours), along with the domain, archive and sponsor contacts listed in the sale.",
      },
      PAY_FAQ,
      SAFE_FAQ,
      SELL_FAQ("newsletter"),
    ],
  },
  "crypto-blockchain": {
    title: "Crypto Businesses for Sale | Buy a Blockchain Project | Durqo",
    description:
      "Crypto platforms, NFT projects and blockchain tools for sale. Compare income, visitors and domain authority, then buy a crypto business safely on Durqo.",
    h1: "Crypto & Blockchain Businesses for Sale",
    intro: "Buy a crypto platform, NFT project or blockchain tool that's already live.",
    aboutHeading: "Buying a crypto or blockchain business on Durqo",
    about: [
      "Listings show monthly revenue, monthly visitors, age and domain authority, plus what the project does and what is included in the sale.",
      "Check smart contract ownership, admin keys, any token holders' rights and the legal rules where you operate before you buy.",
    ],
    faqs: [
      {
        q: "What should I check before buying a crypto project?",
        a: "Confirm who controls the smart contracts and admin keys, whether the code has been audited, what token holders are owed, and whether the project is allowed where you live.",
      },
      PAY_FAQ,
      SAFE_FAQ,
      SELL_FAQ("crypto project"),
    ],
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

// Singular noun per category, for generated FAQ/step copy.
export const CATEGORY_NOUN: Record<string, string> = {
  websites: "website",
  "e-commerce": "online store",
  "youtube-channels": "YouTube channel",
  "social-media-accounts": "social media account",
  saas: "SaaS business",
  "ai-apps-tools": "AI tool",
  "apps-tools": "app",
  "startup-business": "startup",
  "plugins-themes-extensions": "plugin or extension",
  domains: "domain",
  "amazon-stores-kdp": "Amazon or KDP business",
  "service-business": "service business",
  "digital-agencies": "digital agency",
  games: "game",
  newsletters: "newsletter",
  "crypto-blockchain": "crypto project",
};

// Internal links between close categories (helps Google and buyers).
export const RELATED_CATEGORIES: Record<string, string[]> = {
  websites: ["e-commerce", "domains", "newsletters"],
  "e-commerce": ["websites", "amazon-stores-kdp", "social-media-accounts"],
  "youtube-channels": ["social-media-accounts", "websites", "newsletters"],
  "social-media-accounts": ["youtube-channels", "e-commerce", "newsletters"],
  saas: ["ai-apps-tools", "apps-tools", "startup-business"],
  "ai-apps-tools": ["saas", "apps-tools", "startup-business"],
  "apps-tools": ["games", "saas", "ai-apps-tools"],
  "startup-business": ["saas", "ai-apps-tools", "digital-agencies"],
  "plugins-themes-extensions": ["saas", "websites", "apps-tools"],
  domains: ["websites", "startup-business", "e-commerce"],
  "amazon-stores-kdp": ["e-commerce", "websites", "social-media-accounts"],
  "service-business": ["digital-agencies", "websites", "saas"],
  "digital-agencies": ["service-business", "websites", "saas"],
  games: ["apps-tools", "youtube-channels", "websites"],
  newsletters: ["websites", "social-media-accounts", "youtube-channels"],
  "crypto-blockchain": ["saas", "websites", "startup-business"],
};

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/** "How much does it cost" answer from live listing prices (never invented). */
export function costFaq(slug: string, stats: { count: number; min: number; max: number; p25: number; p75: number } | null): CategoryFaq {
  const noun = CATEGORY_NOUN[slug] ?? "business";
  const base = `Prices depend on income, audience, age and what is included in the sale.`;
  if (!stats || stats.count === 0 || stats.max === 0) {
    return { q: `How much does it cost to buy a ${noun}?`, a: `${base} Each listing shows its asking price, and you can message the seller before you decide.` };
  }
  // With 5+ listings, quote the middle half so one test or outlier price
  // doesn't make the range look odd; still computed from real prices.
  const range =
    stats.count === 1 || stats.min === stats.max
      ? `The ${noun} listed on Durqo right now is priced at ${usd(stats.max)}.`
      : stats.count >= 5 && stats.p25 !== stats.p75
        ? `Of the ${stats.count} listings on Durqo right now, most are priced between ${usd(stats.p25)} and ${usd(stats.p75)}.`
        : `The ${stats.count} listings on Durqo right now range from ${usd(stats.min)} to ${usd(stats.max)}.`;
  return { q: `How much does it cost to buy a ${noun}?`, a: `${base} ${range}` };
}

/** "Is it worth it" answer, from the category's own first about paragraph. */
export function worthFaq(slug: string, seo: CategorySeo): CategoryFaq {
  const noun = CATEGORY_NOUN[slug] ?? "business";
  const article = /^[aeiou]/i.test(noun) ? "an" : "a";
  return { q: `Is it worth buying ${article} ${noun} instead of starting one?`, a: seo.about[0] };
}

export function howToSteps(slug: string): { title: string; body: string }[] {
  const noun = CATEGORY_NOUN[slug] ?? "business";
  return [
    { title: "Browse and compare", body: `Filter ${noun} listings by price, income and age, and compare the figures side by side.` },
    { title: "Check the proof", body: "Read the overview, numbers and proof on each listing, and ask the seller anything by message or in the comments." },
    { title: "Pay your way", body: "Pay by card through Stripe, in BDT with bKash, Nagad, Rocket or bank, or through Escrow.com. Buyers pay no marketplace fee." },
    { title: "Take over safely", body: "The seller hands everything over in the Transfer Room. You get 7 days to check, and the seller is paid only after you approve." },
  ];
}
