// Durqo Assistant knowledge (Dec 23, 2026: "only durqo er ja ache oi gulor
// majhei answer korbe… kono third party use korbna").
//
// Every answer here is copied or condensed from Durqo's own published pages
// (buyer FAQ, seller FAQ, Payment & Withdrawal, How to buy/sell, contact) and
// src/lib/fees.ts. No outside AI or service is used: matching runs in the
// visitor's browser. When nothing matches, the widget offers the human
// contact form instead of guessing.
//
// `keys` are matched against the visitor's question: English, Banglish and a
// few Bangla words. Multi-word keys count more than single words; a key
// starting with "*" marks a strong intent word ("tulbo" = withdraw).

import { SUCCESS_FEE_TIERS, fmtRate } from "@/lib/fees";

export type AssistantLink = { href: string; label: string };
export type AssistantEntry = {
  id: string;
  q: string; // shown as the question / suggestion chip
  keys: string[];
  a: string;
  links?: AssistantLink[];
};

const [t1, t2, t3] = SUCCESS_FEE_TIERS;
const feeLine = `${fmtRate(t1.rate)} under $50,000, ${fmtRate(t2.rate)} from $50,000 to $250,000, and ${fmtRate(t3.rate)} above $250,000`;

export const ASSISTANT_ENTRIES: AssistantEntry[] = [
  {
    id: "what-is-durqo",
    q: "What is Durqo?",
    keys: ["what is durqo", "durqo ki", "about durqo", "marketplace", "who are you", "tumi ke", "ki kore"],
    a: "Durqo is a marketplace to buy and sell digital businesses: websites, SaaS, apps, YouTube channels, social media accounts, e-commerce stores, domains and more. Every listing is reviewed by our team before it goes live, and the seller is paid only after the buyer approves the handover. You can buy and sell in both USD and BDT.",
    links: [{ href: "/buy", label: "Browse listings" }, { href: "/about", label: "About Durqo" }],
  },
  {
    id: "buyer-free",
    q: "Is it free for buyers?",
    keys: ["buyer fee", "free for buyer", "buyer free", "kinte taka lage", "buyer charge", "free", "fri", "kono charge", "buyer der"],
    a: "Yes. Browsing, messaging sellers and creating an account are all free. Only sellers pay a fee, and only once a sale completes.",
  },
  {
    id: "seller-fee",
    q: "How much does Durqo charge sellers?",
    keys: ["fee", "fees", "commission", "charge", "koto taka", "koto percent", "success fee", "khoroch", "cost to sell", "seller fee", "percentage", "kata"],
    a: `A tiered success fee based on the final sale price: ${feeLine}. There is no listing fee and no monthly subscription. The fee is deducted only when your business sells.`,
    links: [{ href: "/payments", label: "Payment & Withdrawal" }],
  },
  {
    id: "list-free",
    q: "Is it free to list my business?",
    keys: ["free to list", "listing fee", "list korte taka", "post korte taka", "listing free", "subscription"],
    a: "Yes. There's no upfront listing fee and no monthly subscription. Durqo only charges a success fee, and only once your business actually sells.",
    links: [{ href: "/sell", label: "List your business" }],
  },
  {
    id: "how-to-sell",
    q: "How do I sell my business?",
    keys: ["sell", "sell my", "bikri", "bechte", "bechbo", "bikri korbo", "create listing", "add listing", "list my business", "post my business", "listing dibo", "listing korbo"],
    a: "Sign up for a free seller account, then use \"Add New Business\" from your seller dashboard to build your listing. Our team reviews it for accuracy and completeness before it goes live, and you can list as many businesses as you like.",
    links: [{ href: "/sell", label: "Sell a business" }, { href: "/how-to-sell", label: "How selling works" }],
  },
  {
    id: "how-to-buy",
    q: "How do I buy a business?",
    keys: ["buy", "how to buy", "kinbo", "kinte", "kivabe kinbo", "purchase", "kena", "kinte chai"],
    a: "Browse the marketplace, check each listing's numbers and proof, and ask the seller anything by message or in the comments. When you're ready, pay by card, in BDT, or through Escrow.com. The seller then hands everything over in your Transfer Room, and you approve once it all matches.",
    links: [{ href: "/buy", label: "Browse listings" }, { href: "/how-to-buy", label: "How buying works" }],
  },
  {
    id: "payment-methods",
    q: "What payment methods can I use?",
    keys: ["payment", "pay", "payment method", "card", "stripe", "bkash", "nagad", "rocket", "bank", "sslcommerz", "bdt", "ki diye pay", "kivabe pay", "taka dibo", "visa", "mastercard"],
    a: "You can pay in USD or BDT: card via Stripe (USD), Escrow.com (USD) for extra protection on a single purchase, or bKash / Rocket / Nagad / Bank via SSLCommerz for buyers paying in Bangladeshi Taka (BDT).",
    links: [{ href: "/payments", label: "Payment & Withdrawal" }],
  },
  {
    // Dec 23, 2026 ("BDT and USD buy sell kora jai amader website e, only BDT nah").
    id: "currency",
    q: "Can I buy and sell in USD and BDT?",
    keys: ["usd", "dollar", "dollars", "bdt", "taka", "currency", "both currency", "usd and bdt", "dollar e", "takay", "taka te", "mudra"],
    a: "Yes, both. Listings are priced in US dollars (USD). Buyers can pay in USD by card through Stripe or through Escrow.com, or pay in Bangladeshi Taka (BDT) with bKash, Nagad, Rocket or bank through SSLCommerz. Sellers can withdraw by Bank Transfer, bKash, Rocket or Nagad, or internationally through PayPal or Wise.",
    links: [{ href: "/payments", label: "Payment & Withdrawal" }, { href: "/buy-and-sell-digital-businesses-in-bdt", label: "Buying and selling in BDT" }],
  },
  {
    id: "outside-bd",
    q: "Do I need to be in Bangladesh to buy?",
    keys: ["outside bangladesh", "from usa", "from canada", "international", "foreign", "bidesh", "other country", "need to be in bangladesh"],
    a: "No. Card payments (Stripe) and Escrow.com are available to buyers anywhere. The bKash/Rocket/Nagad/Bank option is for buyers paying in Bangladeshi Taka.",
    links: [{ href: "/payments", label: "Payment & Withdrawal" }],
  },
  {
    id: "payment-safe",
    q: "Is my payment held securely?",
    keys: ["safe", "secure", "nirapod", "scam", "trust", "protection", "held", "escrow", "froud", "fraud", "taka hold"],
    a: "Yes. For card and SSLCommerz purchases, Durqo holds your payment until you click Approve Transfer in your Transfer Room. Choosing Escrow.com holds your full payment with that independent, licensed escrow company instead.",
  },
  {
    id: "transfer-room",
    q: "What is the Transfer Room?",
    keys: ["transfer room", "handover", "hand over", "asset transfer", "transfer", "bujhe pabo", "kivabe pabo", "deliver", "delivery"],
    a: "It's the shared space, separate from the payment screen, where a purchase is handed over. Every order gets one. The seller submits each asset one at a time, the buyer inspects it and marks it Received, and clicking Approve Transfer completes the sale and releases the payment.",
    links: [{ href: "/transfer-room", label: "The Transfer Room" }],
  },
  {
    id: "after-pay",
    q: "What happens right after I pay?",
    keys: ["after pay", "after payment", "pay korar por", "taka deyar por", "then what", "next step"],
    a: "You're taken straight to your order's Transfer Room (also under Asset Transfers in your dashboard). As the seller hands over each asset, mark it Received, then click Approve Transfer once everything matches what was agreed.",
  },
  {
    id: "issue",
    q: "What if something doesn't match the listing?",
    keys: ["issue", "problem", "somossa", "not match", "mile na", "wrong", "report", "report an issue", "vul", "missing"],
    a: "During your inspection window, click Report an Issue in the Transfer Room instead of approving. Your payment stays held and nothing is released to the seller automatically. Durqo's team reviews the evidence before deciding what happens next.",
    links: [{ href: "/report-an-issue", label: "Report an issue" }],
  },
  {
    id: "refund",
    q: "Can I get a refund?",
    keys: ["refund", "ferot", "money back", "taka ferot", "dispute", "cancel after"],
    a: "Disputes must be reported within 7 days of the transaction completing. Refunds are granted for confirmed fraud, material misrepresentation, or a seller's breach of the agreed terms. Where a dispute can't be resolved directly with the seller, Durqo reviews the evidence and helps mediate. Contact support@durqo.com as soon as possible.",
  },
  {
    id: "cancel",
    q: "Can I cancel an order before I pay?",
    keys: ["cancel", "cancel order", "batil"],
    a: "Yes. Nothing is charged until you complete checkout, so you can simply leave the payment page without confirming.",
  },
  {
    id: "withdraw-when",
    q: "When can I withdraw my earnings?",
    keys: ["*withdraw", "*withdrawal", "*payout", "*tulbo", "*tolbo", "*tulte", "*tolte", "kobe tulbo", "payout koto din", "taka pete koto din", "taka tulbo", "taka tolbo", "kobe pabo", "earning", "earnings", "get paid", "paid kobe"],
    a: "Once the buyer approves the transfer and any required review is complete, request a withdrawal from your Earnings dashboard. Before your very first withdrawal you need identity verification (KYC). Durqo normally processes eligible payout requests within 3–5 business days; your bank or payout provider may take extra time.",
    links: [{ href: "/seller-payouts", label: "How seller payouts work" }],
  },
  {
    id: "withdraw-methods",
    q: "Which withdrawal methods are available?",
    keys: ["withdraw method", "payout method", "bkash e tulte", "paypal", "wise", "bank transfer", "withdraw limit", "limit", "daily limit"],
    a: "Bank Transfer, bKash, Rocket, Nagad, PayPal or Wise. bKash, Rocket and Nagad each have their own limit of ৳50,000 per day and ৳300,000 per month; the other methods have no such cap.",
    links: [{ href: "/payments", label: "Payment & Withdrawal" }],
  },
  {
    id: "kyc",
    q: "What is identity verification (KYC)?",
    keys: ["kyc", "verify account", "verify my account", "account verify", "verify", "verification", "verified", "nid", "passport", "id card", "identity", "birth certificate", "driving license", "document"],
    a: "Upload an ID document from your dashboard: a Passport, National ID, Driving License or Birth Certificate. Once Durqo's team approves it, your profile shows a Verified badge. It's optional for the badge, but required before your first withdrawal, and your payout account name must match your verified legal name.",
  },
  {
    id: "review-time",
    q: "How long does listing review take?",
    keys: ["review", "approve", "kotodin", "koto din", "how long", "pending", "live hobe", "publish", "kokhon live"],
    a: "Our team manually reviews every submission for accuracy and completeness before it goes live. There's no fixed turnaround time, but we email you as soon as a decision is made.",
  },
  {
    id: "edit-listing",
    q: "Can I edit my listing after it's published?",
    keys: ["edit", "change listing", "update listing", "listing change", "thik korbo", "edit korbo"],
    a: "Yes, at any time, from your My Listings page.",
  },
  {
    id: "ga-verified",
    q: "What does GA Verified mean?",
    keys: ["ga verified", "google analytics", "analytics", "traffic proof", "ga"],
    a: "The seller gave Durqo read-only access to the listing's Google Analytics account and our team reviewed the real traffic numbers shown. It's optional for sellers and helps build buyer trust.",
  },
  {
    id: "reviewed-by-durqo",
    q: "Are listings checked by Durqo?",
    keys: ["reviewed by durqo", "checked", "real listing", "fake", "asol", "vua", "genuine", "verified listing"],
    a: "Every listing is manually reviewed by our team for accuracy and completeness before it's allowed to publish. A Verified seller badge means that seller's identity document was reviewed and approved.",
  },
  {
    id: "ask-seller",
    q: "Can I ask the seller questions?",
    keys: ["ask seller", "message seller", "chat with seller", "contact seller", "seller ke", "question", "proshno"],
    a: "Yes. Check the listing's Questions & Answers, post a question in its Comments section (the seller replies publicly), or message the seller directly with Chat with Seller for a private conversation in your dashboard inbox.",
  },
  {
    id: "account",
    q: "Do I need an account?",
    keys: ["account", "register", "sign up", "signup", "login", "log in", "account khulbo", "registration"],
    a: "Not to browse. Anyone can view listings, but you need a free account to message a seller or make a purchase. After signing up, confirm your email with the 6-digit code we send you.",
    links: [{ href: "/register", label: "Create a free account" }],
  },
  {
    id: "valuation",
    q: "How much is my business worth?",
    keys: ["valuation", "worth", "value", "dam koto", "koto dam", "price my business", "estimate", "mullo"],
    a: "Use Durqo's free valuation tool to get an estimate before you list. Final prices depend on income, traffic, age and what's included in the sale.",
    links: [{ href: "/valuation", label: "Free valuation" }],
  },
  {
    id: "categories",
    q: "What kinds of businesses can I buy or sell?",
    keys: ["category", "categories", "types", "kind of business", "ki ki business", "kon kon business", "what can i buy", "what can i sell"],
    a: "Websites, E-commerce, YouTube Channels, Social Media Accounts, SaaS, AI Apps & Tools, Android & iOS Apps, Startups, Plugins/Themes/Extensions, Domains, Amazon Stores & KDP, Service Businesses, Digital Agencies, Games, Newsletters, and Crypto & Blockchain.",
    links: [{ href: "/buy", label: "Browse all categories" }],
  },
  {
    id: "orders",
    q: "Where are my orders and receipts?",
    keys: ["order", "orders", "receipt", "invoice", "history", "rashid"],
    a: "Your buyer dashboard's Orders page lists every purchase, with a printable receipt for each.",
    links: [{ href: "/dashboard/buyer", label: "Buyer dashboard" }],
  },
  {
    id: "refer",
    q: "Is there a referral program?",
    keys: ["refer", "referral", "affiliate", "earn", "invite", "commission for referring"],
    a: "Yes, Durqo has a Refer & Earn program. See the Refer & Earn page for how it works.",
    links: [{ href: "/earn", label: "Refer & Earn" }],
  },
  {
    id: "contact",
    q: "How do I contact Durqo?",
    keys: ["contact", "support", "help", "jogajog", "email", "phone", "human", "manush", "agent", "call", "talk"],
    a: "Email support@durqo.com (typical reply within 3 hours), use the contact page, or tap \"Talk to a person\" below to send us a message from here.",
    links: [{ href: "/contact", label: "Contact page" }],
  },
];

export const GREETING_RE = /^(hi+|hello+|hey+|salam|assalamu ?alaikum|asalamualaikum|hola|good (morning|evening|afternoon)|নমস্কার|হ্যালো|সালাম)[!. ]*$/i;

export const SUGGESTED_IDS = ["how-to-buy", "how-to-sell", "seller-fee", "currency", "transfer-room", "withdraw-when"];

const STOP = new Set(["the", "a", "an", "is", "are", "i", "my", "to", "do", "does", "can", "how", "what", "of", "for", "in", "on", "it", "and", "ki", "kivabe", "ami", "amar", "er", "e", "te", "ta", "hobe", "kore", "korte", "please", "plz", "durqo"]);

function norm(s: string) {
  return s
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type AssistantMatch = { entry: AssistantEntry; score: number };

/** Scores every entry against the question; returns matches best-first. */
export function matchQuestion(question: string): AssistantMatch[] {
  const text = ` ${norm(question)} `;
  const tokens = text.trim().split(" ").filter((t) => t && !STOP.has(t));
  const results: AssistantMatch[] = [];
  for (const entry of ASSISTANT_ENTRIES) {
    let score = 0;
    for (const raw of entry.keys) {
      const strong = raw.startsWith("*");
      const key = norm(strong ? raw.slice(1) : raw);
      if (!key) continue;
      if (strong) {
        if (tokens.includes(key)) score += 3;
        continue;
      }
      if (key.includes(" ")) {
        if (text.includes(` ${key} `) || text.includes(key)) score += 3;
      } else if (!STOP.has(key)) {
        if (tokens.includes(key)) score += 2;
        else if (key.length >= 4 && tokens.some((t) => t.length >= 4 && (t.startsWith(key) || key.startsWith(t)))) score += 1;
      }
    }
    if (score > 0) {
      // Tie-breaker: words of the question that also appear in the entry's own title.
      const title = ` ${norm(entry.q)} `;
      for (const t of tokens) if (t.length >= 3 && title.includes(` ${t} `)) score += 1;
    }
    if (norm(entry.q) === norm(question)) score += 10;
    if (score > 0) results.push({ entry, score });
  }
  return results.sort((a, b) => b.score - a.score);
}

export function entryById(id: string) {
  return ASSISTANT_ENTRIES.find((e) => e.id === id);
}
