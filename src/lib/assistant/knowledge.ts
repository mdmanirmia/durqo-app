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
import { FEATURED_DAYS, FEATURED_PRICE_USD } from "@/lib/featured-config";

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
    id: "payout-hold",
    q: "Why is my sale's money on hold?",
    keys: ["payout hold", "on hold", "earnings zero", "balance zero", "taka asheni", "withdraw korte parchi na"],
    a: "Sometimes a completed sale is held for a short routine review by Durqo's team before it reaches your balance. Your Earnings page shows how much is held. When the review is done the money moves to your available balance and Durqo emails you.",
    links: [{ href: "/seller-payouts", label: "How Seller Payouts Work" }],
  },
  {
    id: "payment-safe",
    q: "Is my payment held securely?",
    keys: ["safe", "secure", "nirapod", "scam", "trust", "protection", "held", "escrow", "froud", "fraud", "taka hold"],
    a: "Yes. For card and SSLCommerz purchases, Durqo holds your payment until you click Approve Transfer in your Transfer Room. Choosing Escrow.com holds your full payment with that independent, licensed escrow company instead.",
  },
  {
    // 26 Dec 2026 (Master Blueprint, three Sold statuses, migration 096).
    id: "sold-labels",
    q: "What do Sold on Durqo, Sold outside Durqo and No longer available mean?",
    keys: ["sold", "sold on durqo", "sold outside", "no longer available", "seal", "sold label", "bikri hoye geche"],
    a: "\"Sold on Durqo\" (with the green seal) means the business was bought and handed over through Durqo by a real buyer. \"Sold outside Durqo\" means the seller reported a sale made elsewhere. \"No longer available\" means the listing was withdrawn or closed without a completed Durqo sale. Listings marked just \"Sold\" were sold before these labels were introduced. Only completed Durqo sales count in sellers' sales numbers.",
    links: [{ href: "/buy", label: "Browse listings" }],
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
    id: "offers",
    q: "Can I make an offer or negotiate the price?",
    keys: ["offer", "make an offer", "negotiate", "dam kom", "price kom", "discount", "counter", "counter offer", "bargain", "dor kosha"],
    a: "Yes. Click Make an Offer on the listing page and enter a price below the asking price (at least $10). The seller can accept, make a counter-offer or decline, and you can counter back or withdraw. Each offer or counter-offer stays open for 72 hours. If an offer is accepted, the buyer has 7 days to pay at that price with Stripe (USD), SSLCommerz (BDT) or Escrow.com (USD), and both the buyer and the seller need a verified ID before paying. Durqo's fee is worked out on the agreed price, and the money is held by Durqo until the handover is done. Your offers are under Offers in your dashboard.",
    links: [{ href: "/dashboard/buyer/offers", label: "Your offers" }],
  },
  {
    id: "valuation-from-sales",
    q: "How does Durqo's free valuation work? Is it based on real sales?",
    keys: ["valuation", "how much is my business worth", "free valuation", "multiple", "real sales", "valuation method"],
    a: "The free valuation multiplies your yearly profit (or yearly revenue if you aren't profitable yet) by a range. When a category has at least 5 businesses sold on Durqo in the last 24 months with known income, the range comes from what those businesses actually sold for (the middle half of their multiples) and the result says how many sales it is based on. Until then, the range comes from what similar online businesses sold for on major marketplaces such as Flippa, Empire Flippers, Acquire.com and FE International. It is always an estimate, not an appraisal or an offer.",
    links: [{ href: "/valuation", label: "Free valuation" }],
  },
  {
    id: "business-passport",
    q: "What is a Business Passport?",
    keys: ["business passport", "passport page", "ownership history", "owner history", "income history"],
    a: "Every listing has a Business Passport: one page with what Durqo checked (listing review, business ownership, revenue or a pre-revenue status Durqo confirmed, traffic and seller identity), how and when, the monthly income Durqo read directly from connected accounts (Stripe, Paddle, Lemon Squeezy, Gumroad, Envato, WooCommerce), the business's owners on Durqo and a dated timeline. Owners are shown only as Owner 1, Owner 2 and so on, never by name. When a business is sold on Durqo, the Passport passes to the new owner, and the old owner's connected logins and keys are removed. Every Business Passport is public, so anyone can open it; sellers can't hide it. Only Durqo can hide one, for example if something on it needs checking.",
    links: [{ href: "/dashboard/seller", label: "Your listings" }],
  },
  {
    id: "buyer-plans",
    q: "Do buyers have to pay a membership fee?",
    keys: ["membership", "premium buyer", "paid plan", "subscription", "durqo plus", "buyer fee"],
    a: "No. Buying on Durqo is free: browsing, saving, alerts, messaging sellers, offers, the deal room and payment held by Durqo. Buyers pay no Durqo fee on a purchase. There is no paid buyer plan on sale at the moment. Badges and verification can never be bought on any plan; they come only from Durqo's checks.",
    links: [{ href: "/buy", label: "Browse businesses" }],
  },
  {
    id: "saved-listing-alerts",
    q: "Will I be told if a business I saved gets cheaper or sells?",
    keys: ["price drop", "price alert", "wishlist email", "saved listing", "watchlist", "sold alert", "dam komle"],
    a: "Yes. Save a business with the heart button. If the seller lowers the price by 1% or more, or the business is sold, Durqo emails you (at most one price-drop email per business per week; a sold email comes with similar businesses for sale). These emails follow your Durqo email choice and every one has an unsubscribe link.",
    links: [{ href: "/dashboard/buyer/wishlist", label: "Your wishlist" }],
  },
  {
    id: "seller-monthly-report",
    q: "Do sellers get a report on how their listing is doing?",
    keys: ["monthly report", "seller report", "how many views", "listing stats email"],
    a: "Yes. In the first days of each month, sellers with a live listing get an email for the month before: views (compared with the month before; your own visits are not counted), new saves, messages, questions and offers for each listing, with one practical tip. It follows your Durqo email choice and has an unsubscribe link.",
    links: [{ href: "/dashboard/seller", label: "Seller dashboard" }],
  },
  {
    id: "close-a-deal",
    q: "I found a buyer on Facebook or WhatsApp. Can we still use Durqo?",
    keys: ["close a deal", "found a buyer", "facebook buyer", "whatsapp buyer", "private link", "invite buyer", "escrow for my own buyer", "nijer buyer"],
    a: "Yes. Under Close a Deal in your seller dashboard, pick your live listing, enter the price you agreed and create a private link (valid 14 days); you can also have Durqo email it to the buyer. When the buyer accepts, the normal Durqo path follows: both verify ID, accept the confidentiality terms, sign the purchase agreement, the buyer pays Durqo, you hand over in the Transfer Room, and you're paid after the buyer approves. The fee is the same as any Durqo sale and the buyer pays no Durqo fee.",
    links: [{ href: "/dashboard/seller/close-deal", label: "Close a Deal" }],
  },
  {
    id: "transfer-certificate",
    q: "What do I get when the sale is complete?",
    keys: ["certificate", "transfer certificate", "proof of ownership", "after sale", "sale complete", "malikana proman"],
    a: "When the buyer approves the handover, ownership passes to the buyer and Durqo issues a Certificate of Transfer (open it from the Transfer Room; print or save as PDF). It names the business, both sides by their full legal names (a buyer or seller with no legal name on file is asked to confirm it, exactly as on their government ID, before the certificate is issued; it can't be changed afterwards), the date ownership passed and when each side signed electronically in the Transfer Room, but not the price. Anyone can check it at durqo.com/verify with its code or by scanning its QR code. Both sides also get an after-sale checklist (passwords, accounts, backups, removing old access), the seller helps with questions for 14 days, and both can leave a review.",
  },
  {
    id: "purchase-agreement",
    q: "Is there a written agreement when I buy or sell?",
    keys: ["agreement", "contract", "chukti", "sign", "signature", "e-sign", "digital signature", "verify agreement", "certificate"],
    a: "Yes. For a sale agreed through an offer, Durqo prepares a purchase agreement in the private deal room from the deal itself: both sides' verified legal names, the business and its assets, the agreed price, Durqo's fee and the handover through the Transfer Room. Both sides sign electronically by typing their legal name; Durqo records the time, IP address and a SHA-256 fingerprint of the text in a signature certificate. The buyer pays at the agreed price only after both have signed. Anyone can check an agreement at durqo.com/verify with its code; that page shows no price or business details.",
  },
  {
    id: "proof-of-funds",
    q: "How do I show a seller I can pay?",
    keys: ["proof of funds", "funds verified", "bank statement", "show funds", "taka ache proman", "balance proof"],
    a: "Upload a recent bank or investment statement (or a bank letter) in your own name under Proof of Funds in your buyer dashboard. You can cover your account number; Durqo only needs your name, the date, the bank and the balance. Durqo checks it privately and deletes the file once reviewed. Sellers who receive your offers then see \"Funds verified up to $X\" for 90 days, never the document or your exact balance.",
    links: [{ href: "/dashboard/buyer/funds", label: "Proof of funds" }],
  },
  {
    id: "deal-room",
    q: "Where do the buyer and seller share documents after an offer?",
    keys: ["deal room", "documents", "nda", "confidential", "data room", "share documents", "kagoj", "document share"],
    a: "After an offer is accepted, the buyer and seller can open a private deal room from Offers in their dashboard. Both need a verified ID, and both accept confidentiality terms under their legal names before anything opens. Documents are stored privately and open only through Durqo, and every open, upload and question is recorded for both sides to see. Files can be PDF, images, spreadsheets, Word, text or ZIP, up to 25 MB each.",
  },
  {
    id: "issue",
    q: "What if something doesn't match the listing?",
    keys: ["issue", "problem", "somossa", "not match", "mile na", "wrong", "report", "report an issue", "vul", "missing"],
    a: "During your inspection window, click Report an Issue in the Transfer Room instead of approving. Your payment stays held and nothing is released to the seller automatically. The seller has 72 hours to answer in the Transfer Room; then Durqo's team reviews both sides and the evidence before deciding what happens next.",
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
    keys: ["review", "approve", "review kotodin", "review koto din", "listing review", "how long does review", "pending", "live hobe", "publish", "kokhon live"],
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
    q: "What does Connected Google Analytics mean?",
    keys: ["ga verified", "google analytics", "analytics", "traffic proof", "ga", "search console"],
    a: "The seller connected the listing's Google Analytics or Google Search Console to Durqo (read-only). The traffic figures come straight from Google, update automatically and can't be edited by the seller, and they can be used to verify the listing's traffic. If Search Console shows the seller as a verified owner of the website and the site matches the listing, business ownership is verified automatically too (Google Analytics alone doesn't verify ownership). It's optional and helps build buyer trust.",
  },
  {
    id: "reviewed-by-durqo",
    q: "Are listings checked by Durqo?",
    keys: ["reviewed by durqo", "checked", "real listing", "fake", "asol", "vua", "genuine", "verified listing"],
    a: "Every listing is reviewed by our team before it's allowed to publish. Each check (ownership, revenue, traffic, seller identity) then shows on the listing and its Business Passport as verified or not yet, with how and when it was checked. A listing gets the Verified listing badge when every check that applies has passed. A Verified seller badge means that seller's identity document was reviewed and approved.",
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
    keys: ["category", "categories", "types", "kind of business", "ki ki business", "kon kon business", "what can i buy", "what can i sell", "facebook page", "instagram account", "tiktok account", "youtube channel", "sell a website", "sell an app", "domain sell", "page bikri", "channel bikri"],
    a: "You can buy and sell: Websites, E-commerce, YouTube Channels, Social Media Accounts (Facebook pages, Instagram, TikTok and more), SaaS, AI Apps & Tools, Android & iOS Apps, Startups, Plugins/Themes/Extensions, Domains, Amazon Stores & KDP, Service Businesses, Digital Agencies, Games, Newsletters, and Crypto & Blockchain.",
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
    q: "How does Refer & Earn work?",
    keys: ["*refer", "*referral", "affiliate", "invite", "refer korle", "refer kore", "referral link", "commission for referring"],
    a: "Every Durqo account gets a free referral link (Refer & Earn in your dashboard). When someone you referred buys or sells a business on Durqo within 2 years, you earn 25% of Durqo's fee on that deal (on both sides if you referred both). A click is remembered for 90 days. Commissions become available when the buyer approves the transfer, and you can withdraw from $10 after identity verification, by Bank Transfer, PayPal, Wise, bKash, Rocket or Nagad.",
    links: [{ href: "/earn", label: "Refer & Earn" }],
  },
  {
    // Dec 23, 2026: dashboard-only feature, not on any public page.
    id: "featured",
    q: `What do I get from Featured (boost) for $${FEATURED_PRICE_USD}?`,
    keys: ["*featured", "*feature", "*boost", "*promote", "boost korle", "feature korle", "featured listing", "7 days", "5 usd", "$5", "5 dollar", "ki lav", "ki labh", "benefit", "top e", "upore dekhabe", "homepage e dekhabe"],
    a: `Featured costs $${FEATURED_PRICE_USD} for ${FEATURED_DAYS} days (or the same amount in BDT). While it runs, your listing is shown in Featured listings on the Durqo homepage, shown first on the marketplace above every other listing, and gets a gold Featured badge on its card so it stands out. It switches off by itself after ${FEATURED_DAYS} days, and you can buy it again any time to extend. Tick "Featured" when you add a listing, or open your listing's Feature page in the seller dashboard.`,
    links: [{ href: "/dashboard/seller", label: "Seller dashboard" }],
  },
  {
    id: "wishlist",
    q: "How does the wishlist work?",
    keys: ["*wishlist", "save listing", "favourite", "favorite", "heart", "pore dekhbo", "save korbo"],
    a: "Tap the heart on any listing to save it to your wishlist. You need to be logged in; your saved listings are in your buyer dashboard under Wishlist, and the heart in the header shows how many you've saved.",
  },
  {
    id: "notifications",
    q: "Will I get notified about new messages?",
    keys: ["*notification", "*notifications", "notify", "alert", "push", "message miss", "reply janbo"],
    a: "Yes. Turn on browser notifications when Durqo asks (or from your dashboard) and you'll get an alert for new messages, even when the Durqo tab is closed. Durqo also emails you a reminder if a message is still unread after about an hour.",
  },
  {
    id: "email-code",
    q: "I didn't get my verification email",
    keys: ["verification code", "6 digit", "otp", "code pai nai", "email pai nai", "confirm email", "verify email", "spam"],
    a: "After signing up, Durqo emails a 6-digit code to confirm your email. Check your spam or promotions folder too. If it still hasn't arrived, contact support@durqo.com and we'll help.",
  },
  {
    id: "listing-rejected",
    q: "Why was my listing rejected or marked Action required?",
    keys: ["rejected", "reject", "action required", "unpublished", "listing off", "bondho", "approve hoy nai"],
    a: "When a listing needs changes, Durqo's team tells you exactly what to fix: you'll see the reasons on the listing in your seller dashboard and get an email. Update the listing and it goes back for review; a live listing marked Action required is paused until it's fixed and then goes live again.",
  },
  {
    id: "earning-first",
    q: "How do I find businesses that already make money?",
    keys: ["earning", "income", "revenue", "pre-revenue", "pre revenue", "filter", "sort", "aay", "income ache"],
    a: "The marketplace shows earning businesses first. Each listing is labelled Earning (income reported for the last 12 months), Pre-revenue (no income reported yet) or Income not disclosed. In the marketplace filters, set Income generating to Yes to see only businesses that make money, or choose a different order (newest, price, income) from the sort menu. Earning means the seller reports income; whether Durqo checked it is shown in the listing's Verification panel.",
  },
  {
    id: "new-listing-emails",
    q: "Will I be told when new businesses are listed?",
    keys: ["new listing", "alert", "notify", "email", "notun listing", "update", "unsubscribe"],
    a: "Yes. When new listings are approved, Durqo sends one email a day (around 8 pm Bangladesh time) with the new businesses, their asking price and key numbers. New accounts choose at sign-up whether to get these emails (the box is unticked unless you tick it). You can also choose which businesses the email shows (categories, budget, earning businesses only) under Account settings > Email updates. You can turn them on or off any time under Account settings > Email updates, or unsubscribe in one click from the link at the bottom of any of these emails; account emails like messages and payments still arrive.",
  },
  {
    id: "prove-ownership-by-category",
    q: "How do I prove I own my business?",
    keys: ["prove ownership", "ownership proof", "malikana", "page access", "facebook page ownership", "youtube ownership", "app ownership", "domain ownership", "screenshot ownership", "ownership kivabe"],
    a: "Each category has its own steps, shown on your listing's edit page: the \"Get your listing verified\" card at the top shows each check (Business ownership, Revenue, Traffic) as Verified or Not verified (it says \"Your listing is verified\" when all are done). Click a verified check to see how it was verified (method, date and the period its numbers cover); click one that isn't verified to go to its options further down, in the Business Ownership or Proof of Revenue section, or for traffic in the Google Analytics Data section (or Google Search Console Data when only that has data; one of the two is enough: connect it for automatic verification, or add support@durqo.com and upload screenshots), and in a Traffic Verification section for categories without those (revenue is proven in Proof of Revenue itself, with the same options as Add New Business: Option 1 upload each month's income image, Option 2 connect your income source, Option 3 a revenue Loom video, Option 4 a live call). There are three ways, strongest first: 1) give Durqo access to the account that controls the business (for example YouTube Studio Permissions as Viewer, Facebook Page access with partial access, Google Play Console or App Store Connect as a read-only user, Shopify staff, Amazon Seller Central user permissions, or support@durqo.com in Search Console); 2) a live video call where you show the account logged in as you; 3) documents or screenshots in your verified name, such as a domain or hosting invoice, trade licence, developer account or a screenshot of the page that shows you as owner. If documents or screenshots can't be confirmed, Durqo rejects them and asks for access or a live call. Platforms that can't add another user (TikTok, X, KDP, most domain registrars) use a live call or screenshots.",
  },
  {
    id: "newsletter-statistics",
    q: "Where do I enter my newsletter subscribers?",
    keys: ["newsletter subscribers", "subscriber count", "open rate", "click-through rate", "unsubscribe rate", "newsletter stats"],
    a: "When you list a Newsletter, the Add New Business form has a Newsletter statistics card: Subscribers, Open rate, Click-through rate and Unsubscribe rate. They show as Quick Stats on your listing. Your subscribers are your traffic, so they need verifying for the Verified badge: give Durqo access to your newsletter tool (for example add support@durqo.com as a team member in Substack, Beehiiv or Kit), upload screenshots, send a Loom or ask for a live call.",
  },
  {
    id: "connect-search-console",
    q: "Can I connect Google Search Console?",
    keys: ["search console", "connect search console", "gsc", "google search console", "webmasters", "search clicks"],
    a: "Yes, for websites and online stores. Press Connect Search Console in the Add New Business form (Google Search Console Data) or on your listing's Get verified card, and sign in with the Google account that has the website in Search Console. It is read-only: Durqo reads only clicks, impressions and click-through rate for the last 12 complete months, which fill in your Search Console numbers, plus the top search queries, pages, countries and devices. Your listing then shows a Search Console panel like the Google Analytics one: Connected badge, date ranges (7 days, 30 days, 90 days, 12 months, 16 months or custom), a clicks and impressions chart, totals and the top lists. It opens on the last 12 months and is updated daily. If the Search Console site is your listing's website, traffic is verified automatically. If you are a verified owner of the site in Search Console, Durqo can also confirm ownership with one check. Indexed and non-indexed pages are read too: Google has no single number for this, so Durqo asks Google about the pages in your site's sitemaps (up to 50, about weekly) and shows how many are indexed; without a sitemap you can type them yourself. With Search Console connected, no screenshots are needed, and your listing shows it as Connected with numbers updated daily. You can disconnect at any time.",
  },
  {
    id: "connect-adsense-admob",
    q: "Can I connect Google AdSense or AdMob?",
    keys: ["adsense", "admob", "connect adsense", "connect admob", "ad income", "ad revenue"],
    a: "Yes. Websites can connect Google AdSense, and apps and games can connect AdMob, under Proof of Revenue (Option 2) in the Add New Business form or on your listing's Get verified card. Sign in with the Google account that owns the AdSense or AdMob account. It is read-only: Durqo reads only the estimated monthly earnings for the last 12 complete months, in US dollars as Google reports them. Revenue is verified automatically as soon as the account shows income. You can disconnect at any time.",
  },
  {
    id: "unpaid-orders",
    q: "A buyer started checkout but the order isn't paid. What happens?",
    keys: ["awaiting payment", "not paid", "unpaid", "did the buyer pay", "checkout", "order status", "charged"],
    a: "A seller sees an order only once the buyer's payment has been received and confirmed: then the seller is emailed that the listing sold and the Transfer Room opens. An unpaid checkout never shows to the seller and closes automatically after 3 days (10 days for Escrow.com). Never hand anything over to someone who says they've paid outside Durqo.",
  },
  {
    id: "buyer-id-when-needed",
    q: "Do I need to verify my ID to buy a business?",
    keys: ["buyer id", "verify id to buy", "kyc buyer", "id to buy", "identity to buy", "buy now id", "nda buy now"],
    a: "Not when you buy at the asking price: pay by card, Escrow.com or in BDT, and the handover starts in your Transfer Room. No NDA or purchase agreement is needed either. You need a verified ID only for a price agreed through Make an Offer or a seller's private Close a Deal link, because the confidentiality terms (NDA) and the purchase agreement are signed in your legal name. In rare cases Durqo's risk review may ask a buyer to verify a specific order. Sellers always need a verified ID before they can withdraw.",
  },
  {
    id: "connected-data-locked",
    q: "Can I change numbers that come from a connected account?",
    keys: ["locked", "can't edit income", "cannot change revenue", "read only", "edit connected", "change connected numbers", "lock"],
    a: "No. While an account is connected, the numbers read from it are locked and update by themselves every day: Proof of Revenue months (YouTube revenue, Stripe, Paddle, Lemon Squeezy, Gumroad, Envato, WooCommerce, AdSense or AdMob), Google Analytics users, new users, page views and engagement time; Search Console clicks, impressions, CTR and indexed pages; and a connected YouTube channel's subscribers, views, videos, channel age, Channel Overview and Top Performing Videos. This is the same in every category. You can't change them on the edit page or any other way, so buyers see the real numbers. If something looks wrong, press Refresh or Connect again; if you disconnect, the numbers stay as they were last read and you can edit them again.",
  },
  {
    id: "connected-proof-of-revenue",
    q: "Does a connected account fill in Proof of Revenue?",
    keys: ["proof of revenue connected", "revenue auto", "auto fill revenue", "connected revenue", "youtube revenue", "stripe revenue"],
    a: "Yes. When income is read from a connected account (YouTube with revenue access, Stripe, Paddle, Lemon Squeezy, Gumroad, Envato, WooCommerce, Google AdSense or AdMob), the 12 monthly Proof of Revenue boxes in Add New Business are filled from it, and on your live listing Proof of Revenue shows the connected numbers with a Connected badge, updated daily, instead of the numbers you typed. Only US-dollar amounts are used and nothing is converted. Income earned outside the connected accounts, such as sponsorships, isn't included; you can still show it with screenshots, a Loom video or a live call.",
  },
  {
    id: "pre-revenue-starts-earning",
    q: "My listing is pre-revenue. What happens when it starts earning?",
    keys: ["pre-revenue", "pre revenue", "started earning", "income started", "first income", "no longer pre-revenue"],
    a: "It updates by itself. If income is read from a connected account (YouTube with revenue access, Stripe, Paddle, Lemon Squeezy, Gumroad, Envato, WooCommerce, Google AdSense or AdMob), the new income fills Proof of Revenue on the next daily read, the listing stops showing Pre-revenue and shows Earning, and Durqo is told. Revenue is verified automatically at the same time. If you type the income on your listing's edit page instead, the listing also stops showing Pre-revenue and Durqo checks the new income (connect, screenshots, a Loom video or a live call).",
  },
  {
    id: "connected-data-refresh",
    q: "Do connected accounts keep updating?",
    keys: ["refresh", "update connected", "connected data", "reconnect", "connection broken", "stopped working"],
    a: "Yes. Everything you connect (Google Analytics, Search Console, YouTube, Stripe, Paddle, Lemon Squeezy, Gumroad, Envato, WooCommerce, AdSense, AdMob) is read again automatically every day, always up to the latest date (Google Analytics, Search Console and YouTube up to today; income including the current month so far), and the Verification panel's \"data up to\" date follows the latest daily read. The automatic checks themselves are renewed about every 20 days while the connection works. If a connection stops working, for example because access was removed, Durqo emails you once with a link to reconnect. Your existing checks stay on the listing meanwhile.",
  },
  {
    id: "connect-youtube",
    q: "Can I connect my YouTube channel?",
    keys: ["connect youtube", "youtube connect", "youtube analytics", "youtube channel verify", "youtube revenue", "youtube studio"],
    a: "Yes. When you list a YouTube channel, press Connect YouTube in the Add New Business form and sign in with the Google account that owns the channel. It is read-only: Durqo can only read the channel and its analytics, never change or post anything. Durqo then confirms the channel is yours, views for the last 12 months are verified automatically, and if the channel is monetized and you allow it, YouTube's estimated monthly revenue fills your Proof of Revenue and verifies it as soon as it shows income (no revenue screenshots needed then). Your 5 most-viewed videos are also filled in under Top Performing Videos and updated every day; numbers read from the channel are locked while it is connected. Copyright Notes are still written by you. You can disconnect at any time. If you can't connect, you can still give Durqo Viewer access in YouTube Studio, upload screenshots, send a Loom or ask for a live call.",
  },
  {
    id: "verify-while-listing",
    q: "Can I verify my business while I add the listing?",
    keys: ["add new business", "verify while listing", "connect google analytics form", "submit verification", "listing form verification", "draft listing"],
    a: "You can do the verification steps while you fill in Add New Business, before you submit. The first card shows, for your category only, what earns the Verified badge. Proof of Revenue: enter the last 12 months, then use one or more options right under it: upload an income image or document for each month (shown publicly), connect the income source that fits your category (read-only; today Stripe, Paddle, Lemon Squeezy, Gumroad, Envato, WooCommerce, AdSense, AdMob or YouTube, and the form says which ones work for your kind of business), add a Loom video (seen by Durqo only) or ask for a live call. Google Analytics can be connected inside the form: Google opens in a small window and the last-12-months numbers are filled in for you. If you upload Google Analytics screenshots instead, or enter any Search Console data, you must tick that you added support@durqo.com. Business ownership has its own options: give Durqo access, upload documents or screenshots in your name (private), a live call or a Loom recording. Using any of these saves a private draft of your listing; reopening Add New Business continues it. Only you see the draft until you press Create Business.",
  },
  {
    id: "save-draft",
    q: "Can I save my listing and finish it later?",
    keys: ["save draft", "draft", "finish later", "save listing", "continue later", "save kore rakhte", "draft save", "delete draft", "delete listing"],
    a: "Yes. At the bottom of Add New Business press Save Draft (type the business title first). Everything you have typed is kept privately on your draft; only you can see it. Your saved drafts show in My Listings as Draft: press Continue editing to open one with everything filled back in, and press Create Business when everything is ready. You can delete a saved draft yourself from My Listings. Press Preview (next to Save Draft) to see the listing exactly as buyers will, before you submit; only you can open it, and My Listings has a Preview link for saved drafts too. Your listing's edit page also has a Preview button next to Save Changes; it shows the last saved version. Screenshots you pick are saved with the draft too, so they show in the preview and are still there when you come back. Once a listing is submitted you can't delete it; contact Durqo if it needs removing. Screenshots, documents and connections are kept with the draft too. A saved draft is not reviewed or published until you press Create Business.",
  },
  {
    id: "verified-listing",
    q: "What does a Verified listing mean?",
    keys: ["verified", "verified listing", "badge", "reviewed by durqo", "ownership", "verify", "trust", "verified mane"],
    a: "Every live listing is reviewed by Durqo. A Verified listing has also passed these checks: business ownership (the seller connected an account only the owner controls, such as Google Analytics, or logged in to it in a Loom screen recording reviewed by Durqo, or uploaded ownership documents or screenshots in their own verified name, such as a domain registration, hosting invoice, trade licence, app-store developer account or a screenshot of the account page showing them as owner, checked privately by Durqo, or showed it on a live video call; otherwise ownership is confirmed at handover in the Transfer Room), and, if it earns income, revenue read from a connected source, shown in a screen recording or on a live call, or checked against the seller's income screenshots by Durqo. Sellers send recordings from their listing's edit page under \"Get your listing verified\"; Durqo can also check on a live video call with the seller, or in the seller's Google Analytics, Search Console or other accounts after the seller adds support@durqo.com as a viewer. Connecting Google Analytics verifies traffic automatically, and connecting Stripe, Paddle, Lemon Squeezy, Gumroad, Envato or WooCommerce with a read-only key verifies income automatically. Each check shows how it was done. Only what a business has is checked: a business with no revenue can be Verified with ownership alone, and traffic only when the business has traffic: a business that has traffic needs it verified for the badge, and Websites always need verified traffic (Google Analytics and Search Console). Traffic means the audience the business has, in the way that fits it: visitors and users for websites, customers for stores, subscribers for newsletters and YouTube channels, active users for apps and SaaS, followers for social accounts. Listings that hide their revenue can't be Verified. Each check shows its method, the date it was checked and the months its numbers cover on the listing's Verification panel. Checks don't expire and the Verified badge doesn't lapse with time; a revenue or traffic check over 6 months old is marked \"Checked 6+ months ago\" and the seller is reminded once to refresh it (ownership just shows its date). A check ends only if the seller changes key details it depends on, or Durqo ends it. The seller's identity is checked separately, before they are paid and before any NDA or agreement. Verified is not a guarantee of future income.",
  },
  {
    id: "share-listing",
    q: "Can I share my listing on Facebook?",
    keys: ["share", "facebook", "group", "promote", "whatsapp", "more buyers", "post", "share korbo"],
    a: "Yes, please do. About a day after your listing goes live, Durqo emails you a short guide with a Share on Facebook button, a ready-to-post text and tips on which groups to use. Always send interested people to your Durqo listing link: buyers pay only through Durqo, so never take payment directly or share logins before the deal is paid on Durqo.",
  },
  {
    id: "seller-profile",
    q: "Do sellers have a public profile and reviews?",
    keys: ["seller profile", "profile", "rating", "review", "reviews", "star"],
    a: "Yes. Every seller has a public profile showing their verification, active listings, completed sales and buyer reviews. Open it from \"View seller profile\" on any listing.",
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

export const SUGGESTED_IDS = ["how-to-buy", "how-to-sell", "seller-fee", "currency", "featured", "withdraw-when"];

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
        if (tokens.includes(key) || tokens.includes(`${key}s`) || tokens.some((t) => t === key.replace(/s$/, ""))) score += 2;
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
