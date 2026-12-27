import { DashboardNavItem } from "@/components/dashboard/DashboardShell";

export const BUYER_NAV: DashboardNavItem[] = [
  { href: "/dashboard/buyer", label: "Overview", icon: "home" },
  // Orders/Wishlist badges used to be hardcoded placeholder numbers (2 and
  // 3) that never reflected the signed-in buyer's actual data — every buyer
  // saw the same two numbers forever, regardless of how many orders or
  // wishlist items they actually had. Fixed 2026-09-12 (site owner report:
  // dashboard badges not clearing/updating) — both are now live counts
  // computed in DashboardShell.tsx (see ORDERS_HREFS / WISHLIST_HREF
  // there), so no `badge` literal is set here anymore.
  { href: "/dashboard/buyer/orders", label: "Orders", icon: "clipboardList" },
  { href: "/dashboard/buyer/transfers", label: "Asset Transfers", icon: "arrowLeftRight" },
  { href: "/dashboard/buyer/wishlist", label: "Wishlist", icon: "heart" },
  // Step 12 (Dec 26, 2026): offers and price talks.
  { href: "/dashboard/buyer/offers", label: "Offers", icon: "handCoins" },
  // Step 17 (Dec 26, 2026): proof of funds for bigger purchases.
  { href: "/dashboard/buyer/funds", label: "Proof of Funds", icon: "wallet" },
  { href: "/dashboard/buyer/messages", label: "Messages", icon: "messageCircle" },
  // Sep 10, 2026: mirrors the seller's own "Comments" tab — the buyer's
  // side of the same FAQ/Q&A thread (see /dashboard/buyer/comments/page.tsx).
  { href: "/dashboard/buyer/comments", label: "Comments", icon: "helpCircle" },
  { href: "/dashboard/buyer/account", label: "Account Details", icon: "user" },
  { href: "/dashboard/referrals", label: "Refer & Earn", icon: "gift" },
];

export const SELLER_NAV: DashboardNavItem[] = [
  // Same fix as BUYER_NAV above — My Listings/Orders were hardcoded to 3
  // and 1 for every seller, never actually counting that seller's own
  // listings/orders. Now live counts from DashboardShell.tsx.
  { href: "/dashboard/seller", label: "My Listings", icon: "home" },
  { href: "/dashboard/seller/listings/new", label: "Add New Business", icon: "plusCircle" },
  { href: "/dashboard/seller/orders", label: "Orders", icon: "clipboardList" },
  { href: "/dashboard/seller/transfers", label: "Asset Transfers", icon: "arrowLeftRight" },
  { href: "/dashboard/seller/questions", label: "Comments", icon: "helpCircle" },
  // Step 12 (Dec 26, 2026): offers and price talks.
  { href: "/dashboard/seller/offers", label: "Offers", icon: "handCoins" },
  // Step 16 (Dec 26, 2026): private invite for a buyer met elsewhere.
  { href: "/dashboard/seller/close-deal", label: "Close a Deal", icon: "handshake" },
  { href: "/dashboard/seller/messages", label: "Messages", icon: "messageCircle" },
  { href: "/dashboard/seller/verification", label: "Verification", icon: "shieldCheck" },
  { href: "/dashboard/seller/earnings", label: "Earnings", icon: "wallet" },
  { href: "/dashboard/seller/account", label: "Account Details", icon: "user" },
  { href: "/dashboard/referrals", label: "Refer & Earn", icon: "gift" },
  // Dec 5, 2026 ("seller ta tader account theke profile dekhte parbe"):
  // redirects to the seller's own public profile at /seller/[id].
  { href: "/dashboard/seller/profile", label: "Public Profile", icon: "store" },
];

export const ADMIN_NAV: DashboardNavItem[] = [
  { href: "/dashboard/admin", label: "Overview", icon: "home" },
  { href: "/dashboard/admin/listings", label: "Listings", icon: "tag" },
  { href: "/dashboard/admin/users", label: "Users", icon: "users" },
  // Step 7 (Dec 26, 2026): every seller's stage from sign-up to sale.
  { href: "/dashboard/admin/sellers", label: "Seller Tracker", icon: "store" },
  { href: "/dashboard/admin/messages", label: "Messages", icon: "messageCircle" },
  { href: "/dashboard/admin/verification", label: "Verification", icon: "shieldCheck" },
  { href: "/dashboard/admin/orders", label: "Orders", icon: "clipboardList" },
  { href: "/dashboard/admin/transfers", label: "Asset Transfers", icon: "arrowLeftRight" },
  // Step 10 (Dec 26, 2026): held payouts, risk reasons and open disputes with deadlines.
  { href: "/dashboard/admin/risk", label: "Risk & Disputes", icon: "shieldAlert" },
  { href: "/dashboard/admin/funds", label: "Proof of Funds", icon: "wallet" },
  // Step 20 (Dec 26, 2026): paid plan switched off; test memberships only.
  { href: "/dashboard/admin/membership", label: "Membership", icon: "sparkles" },
  { href: "/dashboard/admin/withdrawals", label: "Withdrawals", icon: "wallet" },
  { href: "/dashboard/admin/referrals", label: "Refer & Earn", icon: "gift" },
  // Sep 27, 2026: new /valuation lead-gen tool (src/lib/valuation.ts) —
  // every submission lands in valuation_leads, viewed here.
  { href: "/dashboard/admin/valuation-leads", label: "Valuation Leads", icon: "trendingUp" },
  // Dec 17, 2026: written history of admin and seller actions (admin_activity).
  { href: "/dashboard/admin/activity", label: "Activity History", icon: "history" },
  // Dec 20, 2026: logins, visits, time active and pages per user.
  { href: "/dashboard/admin/analytics", label: "Analytics", icon: "barChart" },
];
