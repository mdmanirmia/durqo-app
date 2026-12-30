// 28 Dec 2026 (owner): every category proves ownership its own way. For each
// category there are three routes, strongest first:
//   A. access / connect: Durqo is added to the account (or GA is connected)
//   B. live call: the seller shows the account on a video call (every category)
//   C. documents or screenshots in the seller's name (every category). If they
//      don't hold up, the admin rejects them and asks for access or a live call.
// Shown to the seller on the "Get verified" card and to the admin next to the
// ownership check. Admins can still choose any method; these come first.

export type OwnershipRoute = "access" | "live_call" | "documents";

export interface OwnershipGuide {
  /** What Durqo is added to, or null when the platform can't add another user. */
  access: string | null;
  /** What the seller shows on a live call. */
  liveCall: string;
  /** Documents or screenshots that count. */
  documents: string;
  /** What the admin compares before marking ownership verified. */
  adminChecks: string[];
  /** Admin methods to suggest first (METHODS_AVAILABLE_NOW.ownership keys). */
  methods: string[];
}

const DOCS_RULE = "The name on it must match your verified ID. Durqo can reject it and ask for access or a live call instead.";

const ACCESS_FIRST = ["durqo_access", "live_call", "ownership_documents"];
const CALL_FIRST = ["live_call", "ownership_documents", "durqo_access"];
const DOCS_FIRST = ["ownership_documents", "live_call", "durqo_access"];

export const OWNERSHIP_GUIDE: Record<string, OwnershipGuide> = {
  websites: {
    access: "Connect Google Search Console from this page: if Google shows you as a verified owner of the site, ownership is verified automatically. You can also connect Google Analytics, or add support@durqo.com to the site's Google Search Console (Settings, Users and permissions, Restricted).",
    liveCall: "Log in to your domain registrar and hosting account and show this domain in them.",
    documents: "Domain registration or hosting invoice in your name, or a screenshot of your registrar account showing the domain.",
    adminChecks: ["The domain in the account is this listing's domain", "The account holder name matches the seller's verified ID"],
    methods: ["gsc_connected", "ga4_connected", ...ACCESS_FIRST],
  },
  "e-commerce": {
    access: "Add support@durqo.com as a staff account in Shopify, or as a user in your WooCommerce admin.",
    liveCall: "Open your store admin, go to Users (or Users and permissions) and show you as the store owner.",
    documents: "Store plan and domain invoices in your name, or a screenshot of the Users page showing you as owner.",
    adminChecks: ["Store name and URL match the listing", "The seller is the store owner, not just staff"],
    methods: ACCESS_FIRST,
  },
  "youtube-channels": {
    access: "Connect YouTube from this page (sign in with Google, read-only), or in YouTube Studio go to Settings, Permissions, Invite, enter support@durqo.com and choose Viewer.",
    liveCall: "Open YouTube Studio, Settings, Permissions and show you as Owner of this channel.",
    documents: "A screenshot of YouTube Studio Settings, Permissions showing you as Owner, or the channel's AdSense account in your name.",
    adminChecks: ["Channel link and subscriber count match the listing", "The seller is the channel Owner"],
    methods: ["youtube_connected", ...ACCESS_FIRST],
  },
  "social-media-accounts": {
    access: "Facebook or Instagram: on the Page go to Settings, Page setup, Page access, Add new, choose the Durqo team's Facebook profile (ask Durqo for its name in Messages) and give partial access (Insights is enough). TikTok, X and others can't add another user: use a live call or a screenshot.",
    liveCall: "Log in and show the account settings. For a Facebook Page show Page access with you under Full control.",
    documents: "A screenshot of the Page access page (Facebook) or the account settings page showing your username.",
    adminChecks: ["Page or username and follower count match the listing", "The seller has Full control (Facebook) or is logged in as the owner"],
    methods: ACCESS_FIRST,
  },
  saas: {
    access: "Give Durqo read-only access to the app's hosting or admin dashboard (for example a viewer seat).",
    liveCall: "Show the code repository settings (GitHub or similar), the hosting dashboard and the domain registrar, all under your account.",
    documents: "Domain, hosting or company registration in your name, or a screenshot of the repository settings showing you as owner.",
    adminChecks: ["Code, hosting and domain belong to the same owner", "The domain is this listing's product"],
    methods: CALL_FIRST,
  },
  "ai-apps-tools": {
    access: "Give Durqo read-only access to the app's hosting or admin dashboard (for example a viewer seat).",
    liveCall: "Show the code repository, hosting dashboard, AI provider account and domain registrar under your account.",
    documents: "Domain, hosting or company registration in your name, or a screenshot of the repository settings showing you as owner.",
    adminChecks: ["Code, hosting, AI account and domain belong to the same owner", "The domain is this listing's product"],
    methods: CALL_FIRST,
  },
  "apps-tools": {
    access: "Google Play Console: Users and permissions, Invite new users, support@durqo.com (view only). App Store Connect: Users and Access, add support@durqo.com with a read-only role.",
    liveCall: "Open Play Console or App Store Connect and show this app under your developer account.",
    documents: "Your developer account details in your name, or a screenshot of the console showing the app and developer name.",
    adminChecks: ["The app's store link matches the listing", "The developer name matches the seller or the seller's company"],
    methods: ACCESS_FIRST,
  },
  "startup-business": {
    access: "Add support@durqo.com to the domain's Search Console or give read-only access to the product's hosting.",
    liveCall: "Show the company's main accounts: domain, hosting and the product admin.",
    documents: "Company registration or trade licence, in your name or showing you as owner or director.",
    adminChecks: ["Company name matches the listing", "The seller is the owner or director"],
    methods: DOCS_FIRST,
  },
  "plugins-themes-extensions": {
    access: "Add support@durqo.com to the marketplace author account where the marketplace allows it (for example a Chrome Web Store group publisher).",
    liveCall: "Log in to your author or developer dashboard and show this product under your account.",
    documents: "Author or payout account details in your name, or a screenshot of the author dashboard showing the product.",
    adminChecks: ["The product page shows the seller's author name", "Sales or downloads match the listing"],
    methods: CALL_FIRST,
  },
  domains: {
    access: null,
    liveCall: "Log in to your registrar and show the domain in your account with its expiry date.",
    documents: "Registration invoice in your name, or a screenshot of your registrar account showing the domain.",
    adminChecks: ["The domain name and expiry date match", "The domain is unlocked or can be unlocked for transfer"],
    methods: DOCS_FIRST,
  },
  "amazon-stores-kdp": {
    access: "Amazon Seller Central: Settings, User permissions, add support@durqo.com. KDP can't add another user: use a live call or a screenshot.",
    liveCall: "Show Seller Central or your KDP Bookshelf with this store or these books under your account.",
    documents: "Business documents for the Amazon account, or a screenshot of Seller Central or the KDP Bookshelf.",
    adminChecks: ["Store or book names match the listing", "The account belongs to the seller or the seller's company"],
    methods: ACCESS_FIRST,
  },
  "service-business": {
    access: "Add support@durqo.com to the website's Search Console or the business's social media page.",
    liveCall: "Show the business's website, social accounts and client tools under your account.",
    documents: "Trade licence or company registration, in your name or showing you as owner.",
    adminChecks: ["Business name matches the listing", "The seller is the owner"],
    methods: DOCS_FIRST,
  },
  "digital-agencies": {
    access: "Add support@durqo.com to the agency website's Search Console or the agency's social media page.",
    liveCall: "Show the agency's website, social accounts and client tools under your account.",
    documents: "Trade licence or company registration, in your name or showing you as owner.",
    adminChecks: ["Agency name matches the listing", "The seller is the owner"],
    methods: DOCS_FIRST,
  },
  games: {
    access: "Add support@durqo.com in Google Play Console, Steamworks or itch.io (as a team member or viewer).",
    liveCall: "Open the developer dashboard and show this game under your account.",
    documents: "Developer account details in your name, or a screenshot of the developer dashboard showing the game.",
    adminChecks: ["The game's store page shows the seller as developer", "Downloads or sales match the listing"],
    methods: ACCESS_FIRST,
  },
  newsletters: {
    access: "Add support@durqo.com as a team member in Substack, Beehiiv, Kit (ConvertKit) or your newsletter tool.",
    liveCall: "Open the newsletter dashboard and show the subscriber count.",
    documents: "A screenshot of the dashboard showing the newsletter name and subscriber count.",
    adminChecks: ["Newsletter name matches the listing", "Subscriber count matches the listing"],
    methods: ACCESS_FIRST,
  },
  "crypto-blockchain": {
    access: "Add support@durqo.com to the project's domain Search Console, code repository or social accounts.",
    liveCall: "Show the project's domain, code repository, social accounts and project admin together.",
    documents: "Company documents, or screenshots of the project's accounts showing you as owner.",
    adminChecks: ["All the project's accounts belong to the same owner", "Names match the listing"],
    methods: CALL_FIRST,
  },
};

export const DEFAULT_OWNERSHIP_GUIDE: OwnershipGuide = {
  access: "Add support@durqo.com to the account that controls the business, if the platform allows it.",
  liveCall: "Show the account that controls the business, logged in as you.",
  documents: "Documents in your name, or a screenshot of the account page showing you as owner.",
  adminChecks: ["The account matches the listing", "The owner name matches the seller's verified ID"],
  methods: ["durqo_access", "live_call", "ownership_documents"],
};

export function ownershipGuide(categorySlug: string | null | undefined): OwnershipGuide {
  return (categorySlug && OWNERSHIP_GUIDE[categorySlug]) || DEFAULT_OWNERSHIP_GUIDE;
}

export const OWNERSHIP_DOCS_RULE = DOCS_RULE;

/** Admin methods in the category's order, then the rest (all stay available). */
export function orderOwnershipMethods(available: string[], categorySlug: string | null | undefined): string[] {
  const first = ownershipGuide(categorySlug).methods.filter((m) => available.includes(m));
  return [...first, ...available.filter((m) => !first.includes(m))];
}
