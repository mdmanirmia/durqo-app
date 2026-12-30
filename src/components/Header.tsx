"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import {
  Heart,
  Menu,
  ArrowRight,
  ArrowUpRight,
  FileText,
  Calculator,
  ListChecks,
  Wallet,
  HelpCircle,
  CreditCard,
  ClipboardCheck,
  MapPin,
  BookOpen,
  X,
  ChevronDown,
  LayoutDashboard,
  Store,
  ShieldCheck,
  LogOut,
  Handshake,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { createClient } from "@/lib/supabase/client";
import { getWishlistCount } from "@/lib/data/wishlist.client";
import { COUNTS_CHANGED_EVENT } from "@/lib/count-events";
import { CATEGORIES } from "@/lib/categories";
import { categoryIcon } from "@/lib/category-icons";

// Dec 23, 2026 (second pass, "AI made and khub e basic… other marketplace
// gulo valo kore dekhe nao"): modelled on Flippa / Acquire.com / Empire
// Flippers. Flat text navigation left-aligned beside the logo, dropdowns
// that open a full-width panel (categories like Flippa's "Browse", icon
// cards like Acquire's "Sellers"), a quiet text link plus one strong CTA
// on the right. No pill containers.
type MegaKey = "buy" | "sell" | "resources";
const NAV: { href: string; label: string; mega?: MegaKey }[] = [
  { href: "/buy", label: "Marketplace", mega: "buy" },
  { href: "/sell", label: "Sell a Business", mega: "sell" },
  { href: "/#how-it-works", label: "How It Works" },
  { href: "/how-to-buy", label: "Resources", mega: "resources" },
  { href: "/about", label: "About" },
];

const SELL_CARDS = [
  { href: "/sell", icon: FileText, title: "List your business", body: "Create a free listing. Our team reviews it before it goes live.", note: "You only pay a success fee when it sells." },
  { href: "/valuation", icon: Calculator, title: "Free Valuation", body: "See what your business could be worth before you list.", note: "Takes a few minutes." },
  { href: "/how-to-sell", icon: ListChecks, title: "How selling works", body: "From listing to Transfer Room to payout, step by step.", note: "Guided at every stage." },
  { href: "/seller-payouts", icon: Wallet, title: "Seller payouts", body: "Withdraw by bank, bKash, Nagad, Rocket, PayPal or Wise.", note: "Paid after the buyer approves." },
];

const RESOURCE_LINKS = [
  { href: "/how-to-buy", icon: BookOpen, title: "How to buy", body: "The buyer's guide, start to finish." },
  { href: "/ways-to-buy", icon: Handshake, title: "Ways to buy", body: "Buy Now, Make an Offer or Close a Deal." },
  { href: "/verify-before-buying", icon: ClipboardCheck, title: "Verify before buying", body: "What to check on any listing." },
  { href: "/payments", icon: CreditCard, title: "Payments", body: "Card, BDT and Escrow.com options." },
  { href: "/transfer-room", icon: ShieldCheck, title: "Transfer Room", body: "How handovers and approvals work." },
  { href: "/buyer-faq", icon: HelpCircle, title: "Buyer FAQ", body: "Answers before you make an offer." },
  { href: "/seller-faq", icon: HelpCircle, title: "Seller FAQ", body: "Fees, payouts and listing rules." },
  { href: "/durqo-bangladesh", icon: MapPin, title: "Durqo for Bangladesh", body: "Buy and sell in BDT." },
];

// Oct 5, 2026 ("header er design ta aro premium kora jai kina dekho"):
// visual-only premium pass. Auth, badge-count and menu logic are unchanged.
// - Logo slightly larger and tighter; nav items became soft pills with a
//   brand dot under the active section (active now also matches sub-paths).
// - A hairline divider separates navigation from account actions.
// - "Hi, {name}" became a bordered pill with an initials avatar; its dropdown
//   gained a signed-in header, icons per dashboard, and Log out moved inside
//   it (it was a separate bordered button next to the pill).
// - Wishlist/cart icon buttons are round, 40px, with a softer hover.
// - The bar gains a soft shadow once the page is scrolled. Background is
//   fully opaque (a translucent/blurred version let dark sections show
//   through while scrolling).
// Dec 23, 2026 ("header ta aro premium korte chassi… cart er toh apatoto
// kono kaj nei… login kora chara wishlist dekhate chassina"):
// - Cart button removed from the header (the /cart page itself still works).
// - Wishlist shows only when signed in, next to the account pill, and is
//   also in the account dropdown and the mobile menu.
// - Navigation sits centred in a soft segmented pill; the active page gets
//   a raised white tab. Free Valuation is marked with a sparkle.
// - Logged out: "Log in" plus a dark "Register" button with an arrow.
function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function isActive(pathname: string, href: string) {
  if (href.includes("#")) return false;
  return pathname === href || pathname.startsWith(href + "/");
}

export default function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState<string | null | undefined>(undefined); // undefined = still checking, null = logged out
  const [wishlistCount, setWishlistCount] = useState(0);
  // Sep 16, 2026 ("Drowpdown e Seller Dashboard and Buyer Dashboard diba"):
  // the "Hi, {name}" pill now opens a small dropdown so a seller who's also
  // browsing as a buyer (or vice versa) can jump straight to either
  // dashboard from any page, instead of only ever linking to /dashboard/buyer.
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  // Oct 2, 2026 ("admin email diye login korle header menu te admin
  // dashboard o thakne seller and buyer er sathe. eita only admin er
  // jonno" — the header's Buyer/Seller Dashboard dropdown should also
  // offer Admin Dashboard when signed in as an admin, visible only to
  // admins): read alongside full_name in the same profiles lookup below,
  // so no extra round trip.
  const [isAdmin, setIsAdmin] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  // Remembers which page the panel was opened on, so it is closed after a
  // navigation without a set-state-in-effect.
  const [megaState, setMegaState] = useState<{ key: MegaKey; path: string } | null>(null);
  const mega = megaState && megaState.path === pathname ? megaState.key : null;
  const setMega = (key: MegaKey | null) => setMegaState(key ? { key, path: pathname } : null);
  const [mobileSection, setMobileSection] = useState<MegaKey | null>(null);
  const megaTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function openMega(key: MegaKey) {
    if (megaTimer.current) clearTimeout(megaTimer.current);
    setMega(key);
  }
  function scheduleClose() {
    if (megaTimer.current) clearTimeout(megaTimer.current);
    megaTimer.current = setTimeout(() => setMegaState(null), 140);
  }

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 4);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Wishlist/cart badge counts. Refetched on mount, on auth changes, and
  // whenever any component reports a wishlist/cart mutation via the shared
  // COUNTS_CHANGED_EVENT (see src/lib/count-events.ts) — WishlistButton,
  // CartButton, and the /cart page's own remove/checkout actions all fire
  // it, so the header stays in sync no matter where the change happened.
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let cancelled = false;

    async function refreshCounts(signedIn: boolean) {
      if (!signedIn) {
        if (!cancelled) setWishlistCount(0);
        return;
      }
      const wishlist = await getWishlistCount();
      if (!cancelled) setWishlistCount(wishlist);
    }

    supabase.auth.getUser().then(({ data }) => refreshCounts(!!data.user));

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      refreshCounts(!!session?.user);
    });

    function handleCountsChanged() {
      supabase!.auth.getUser().then(({ data }) => refreshCounts(!!data.user));
    }
    window.addEventListener(COUNTS_CHANGED_EVENT, handleCountsChanged);

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
      window.removeEventListener(COUNTS_CHANGED_EVENT, handleCountsChanged);
    };
  }, []);

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    async function loadName(userId: string, fallback: string) {
      const { data: profile } = await supabase!.from("profiles").select("full_name, role").eq("id", userId).single();
      if (!cancelled) {
        setName(profile?.full_name ?? fallback);
        setIsAdmin(profile?.role === "admin");
      }
    }

    if (!supabase) {
      Promise.resolve().then(() => {
        if (!cancelled) {
          setName(null);
          setIsAdmin(false);
        }
      });
      return () => {
        cancelled = true;
      };
    }

    supabase.auth.getUser().then(({ data }) => {
      if (cancelled) return;
      if (data.user) loadName(data.user.id, data.user.email ?? "Account");
      else {
        setName(null);
        setIsAdmin(false);
      }
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) loadName(session.user.id, session.user.email ?? "Account");
      else {
        setName(null);
        setIsAdmin(false);
      }
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Close the user-menu dropdown on outside click, Escape, or navigation —
  // same pattern DashboardShell's mobile section-switcher already uses.
  useEffect(() => {
    if (!userMenuOpen) return;
    function handlePointerDown(e: MouseEvent) {
      if (userMenuRef.current && userMenuRef.current.contains(e.target as Node)) return;
      setUserMenuOpen(false);
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setUserMenuOpen(false);
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKey);
    };
  }, [userMenuOpen]);

  useEffect(() => {
    setUserMenuOpen(false);
  }, [pathname]);

  // Sep 21, 2026 (mobile menu polish): the mobile dropdown already closes
  // itself on every link's own onClick, but that never fires on a browser
  // back/forward navigation — this catches that case too, same "close on
  // route change" reasoning as userMenuOpen just above. Kept as its own
  // effect (rather than folded into the one above) since eslint's
  // set-state-in-effect rule flags an effect body that calls setState more
  // than once.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mega) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMegaState(null);
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [mega]);

  async function handleLogOut() {
    const supabase = createClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    setOpen(false);
    router.push("/");
    router.refresh();
  }

  const menuItemClass =
    "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-ink-soft transition-colors hover:bg-paper-sunk hover:text-ink";

  // Dec 23, 2026 (third pass, after Mercury / Linear / Stripe / Ramp): on
  // the homepage the header sits transparently on the navy hero with white
  // type, then turns solid white once you scroll or open a menu.
  const overlay = pathname === "/" && !scrolled && !mega && !open && !userMenuOpen;

  const megaLink = "group flex items-start gap-3 rounded-xl p-3 transition-colors hover:bg-paper-sunk";

  return (
    <header
      onMouseLeave={scheduleClose}
      className={clsx(
        "sticky top-0 z-40 border-b transition-[background-color,box-shadow,border-color] duration-300",
        overlay
          ? "border-white/[0.08] bg-transparent"
          : clsx(
              // Opaque: a translucent bar turned grey over the navy page bands.
              "bg-paper-raised",
              scrolled || mega ? "border-rule shadow-[0_1px_0_rgba(15,23,42,0.04),0_8px_24px_-16px_rgba(15,23,42,0.25)]" : "border-rule/70"
            )
      )}
    >
      {/* Fixed height lives on this row, not on <header>, so the mobile
          dropdown below can grow the header (Sep 21, 2026 fix). */}
      <div className="mx-auto flex h-[72px] max-w-[1280px] items-center px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          onMouseEnter={scheduleClose}
          className={clsx("flex shrink-0 items-baseline font-display text-[1.5rem] font-bold tracking-tight transition-colors", overlay ? "text-white" : "text-ink")}
        >
          durqo<span className="text-brand">.</span>
        </Link>

        <nav className="ml-8 hidden h-full items-stretch md:flex lg:ml-10" aria-label="Main">
          {NAV.map((item) => {
            const active = isActive(pathname, item.href) || (item.mega === "buy" && pathname.startsWith("/listing"));
            const isOpen = item.mega !== undefined && mega === item.mega;
            const cls = clsx(
              "relative flex h-full items-center gap-1 whitespace-nowrap px-3 text-[0.92rem] font-medium transition-colors lg:px-3.5",
              overlay
                ? active || isOpen
                  ? "text-white"
                  : "text-white/70 hover:text-white"
                : active || isOpen
                  ? "text-ink"
                  : "text-ink-soft hover:text-ink"
            );
            const underline = (active || isOpen) && (
              <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-brand lg:inset-x-3.5" aria-hidden />
            );
            if (!item.mega) {
              return (
                <Link key={item.href} href={item.href} onMouseEnter={scheduleClose} aria-current={active ? "page" : undefined} className={cls}>
                  {item.label}
                  {underline}
                </Link>
              );
            }
            const key = item.mega;
            return (
              <button
                key={item.href}
                type="button"
                aria-expanded={isOpen}
                aria-haspopup="true"
                onMouseEnter={() => openMega(key)}
                onClick={() => setMega(isOpen ? null : key)}
                className={cls}
              >
                {item.label}
                <ChevronDown size={14} className={clsx("transition-transform", overlay ? "text-white/50" : "text-ink-faint", isOpen && "rotate-180")} aria-hidden />
                {underline}
              </button>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2" onMouseEnter={scheduleClose}>
          <Link
            href="/valuation"
            className={clsx(
              "mr-1 hidden whitespace-nowrap px-2 text-[0.92rem] font-medium transition-colors xl:inline-block",
              overlay ? "text-white/70 hover:text-white" : "text-ink-soft hover:text-ink"
            )}
          >
            Free Valuation
          </Link>
          {name && (
            <Link
              href="/dashboard/buyer/wishlist"
              aria-label="Wishlist"
              title="Wishlist"
              className={clsx(
                "relative hidden h-10 w-10 place-items-center rounded-full transition-colors sm:grid",
                overlay ? "text-white/80 hover:bg-white/10 hover:text-white" : "text-ink-soft hover:bg-paper-sunk hover:text-ink"
              )}
            >
              <Heart size={19} />
              {wishlistCount > 0 && (
                <span className="mono absolute right-0.5 top-0.5 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-brand px-1 text-[0.6rem] font-semibold leading-none text-white ring-2 ring-paper-raised">
                  {wishlistCount > 99 ? "99+" : wishlistCount}
                </span>
              )}
            </Link>
          )}
          {name ? (
            <div className="relative hidden sm:block" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                className={clsx(
                  "flex h-10 items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm font-medium text-ink transition-colors",
                  overlay
                    ? "border-white/20 text-white hover:border-white/40"
                    : userMenuOpen
                      ? "border-ink/40 bg-paper-sunk"
                      : "border-rule-strong hover:border-ink/40"
                )}
              >
                <span className={clsx("grid h-8 w-8 place-items-center rounded-full text-[0.7rem] font-bold", overlay ? "bg-white text-ink" : "bg-ink text-white")}>
                  {initials(name)}
                </span>
                <span className="max-w-[140px] truncate">{name}</span>
                <ChevronDown size={14} className={clsx("transition-transform", overlay ? "text-white/60" : "text-ink-faint", userMenuOpen && "rotate-180")} />
              </button>
              {userMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-xl border border-rule bg-paper-raised shadow-[0_16px_40px_-12px_rgba(15,23,42,0.25)]"
                >
                  <div className="border-b border-rule px-4 py-3">
                    <p className="text-xs text-ink-faint">Signed in as</p>
                    <p className="truncate text-sm font-semibold text-ink">{name}</p>
                  </div>
                  <div className="p-1.5">
                    {isAdmin && (
                      <Link href="/dashboard/admin" role="menuitem" onClick={() => setUserMenuOpen(false)} className={menuItemClass}>
                        <ShieldCheck size={16} className="text-brand" />
                        Admin Dashboard
                      </Link>
                    )}
                    <Link href="/dashboard/buyer" role="menuitem" onClick={() => setUserMenuOpen(false)} className={menuItemClass}>
                      <LayoutDashboard size={16} className="text-brand" />
                      Buyer Dashboard
                    </Link>
                    <Link href="/dashboard/seller" role="menuitem" onClick={() => setUserMenuOpen(false)} className={menuItemClass}>
                      <Store size={16} className="text-brand" />
                      Seller Dashboard
                    </Link>
                    <Link href="/dashboard/buyer/wishlist" role="menuitem" onClick={() => setUserMenuOpen(false)} className={menuItemClass}>
                      <Heart size={16} className="text-brand" />
                      Wishlist
                      {wishlistCount > 0 && <span className="mono ml-auto text-xs text-ink-faint">{wishlistCount}</span>}
                    </Link>
                  </div>
                  <div className="border-t border-rule p-1.5">
                    <button type="button" role="menuitem" onClick={handleLogOut} className={clsx(menuItemClass, "w-full")}>
                      <LogOut size={16} className="text-ink-faint" />
                      Log out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : name === null ? (
            <>
              <Link
                href="/login"
                className={clsx(
                  "hidden whitespace-nowrap rounded-lg px-3.5 py-2 text-[0.92rem] font-medium transition-colors sm:inline-block",
                  overlay ? "text-white hover:bg-white/10" : "text-ink hover:bg-paper-sunk"
                )}
              >
                Log in
              </Link>
              <Link
                href="/register"
                className={clsx(
                  "group hidden items-center gap-1.5 whitespace-nowrap rounded-full px-5 py-2.5 text-[0.9rem] font-semibold transition-all sm:inline-flex",
                  overlay
                    ? "bg-white text-ink shadow-[0_8px_24px_-12px_rgba(16,185,129,0.6)] hover:bg-emerald-50"
                    : "bg-[#0b1324] text-white shadow-[0_8px_20px_-12px_rgba(11,19,36,0.8)] hover:bg-[#16213a]"
                )}
              >
                Register
                <ArrowRight size={15} className="text-brand transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </>
          ) : null}
          <button
            aria-label="Menu"
            className={clsx(
              "grid h-10 w-10 place-items-center rounded-lg border md:hidden",
              overlay ? "border-white/20 text-white" : "border-rule-strong text-ink"
            )}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {/* Full-width dropdown panels (desktop). */}
      {mega && (
        <div
          onMouseEnter={() => openMega(mega)}
          className="absolute inset-x-0 top-full hidden border-b border-rule bg-paper-raised shadow-[0_24px_40px_-24px_rgba(15,23,42,0.25)] md:block"
        >
          <div className="mx-auto max-w-[1280px] px-4 py-7 sm:px-6 lg:px-8">
            {mega === "buy" && (
              <div className="grid grid-cols-[minmax(0,1fr)_280px] gap-10">
                <div>
                  <p className="mb-3 text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-ink-faint">Browse by category</p>
                  <div className="grid grid-cols-2 gap-x-6 gap-y-0.5 lg:grid-cols-3">
                    {CATEGORIES.map((c) => {
                      const Icon = categoryIcon(c.id);
                      return (
                        <Link key={c.id} href={`/buy/${c.id}`} className="group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-ink-soft transition-colors hover:bg-paper-sunk hover:text-ink">
                          <Icon size={16} className="shrink-0 text-ink-faint transition-colors group-hover:text-brand-strong" aria-hidden />
                          {c.name}
                        </Link>
                      );
                    })}
                  </div>
                </div>
                <div className="flex flex-col justify-between rounded-xl bg-[#0b1324] p-5 text-white">
                  <div>
                    <p className="text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-emerald-400">Marketplace</p>
                    <p className="mt-2 text-lg font-semibold leading-snug">Every listing is reviewed before it goes live.</p>
                    <p className="mt-2 text-sm leading-relaxed text-white/65">Compare real numbers, ask the seller anything, and pay by card, BDT or Escrow.com.</p>
                  </div>
                  <Link href="/buy" className="mt-5 inline-flex items-center gap-1.5 self-start rounded-lg bg-white px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-emerald-50">
                    Browse all listings <ArrowRight size={15} aria-hidden />
                  </Link>
                </div>
              </div>
            )}
            {mega === "sell" && (
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {SELL_CARDS.map(({ href, icon: Icon, title, body, note }) => (
                  <Link key={href} href={href} className="group flex flex-col rounded-xl border border-rule bg-paper-sunk/50 p-5 transition-colors hover:border-ink/20 hover:bg-paper-sunk">
                    <span className="grid h-10 w-10 place-items-center rounded-lg bg-paper-raised text-brand-strong ring-1 ring-rule">
                      <Icon size={18} aria-hidden />
                    </span>
                    <span className="mt-4 flex items-center gap-1 text-[0.95rem] font-semibold text-ink">
                      {title}
                      <ArrowUpRight size={15} className="text-ink-faint opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
                    </span>
                    <span className="mt-1 text-sm leading-relaxed text-ink-soft">{body}</span>
                    <span className="mt-3 text-xs italic text-ink-faint">{note}</span>
                  </Link>
                ))}
              </div>
            )}
            {mega === "resources" && (
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 lg:grid-cols-4">
                {RESOURCE_LINKS.map(({ href, icon: Icon, title, body }) => (
                  <Link key={href} href={href} className={megaLink}>
                    <Icon size={18} className="mt-0.5 shrink-0 text-brand-strong" aria-hidden />
                    <span>
                      <span className="block text-sm font-semibold text-ink">{title}</span>
                      <span className="block text-[0.8rem] leading-snug text-ink-soft">{body}</span>
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {open && (
        <nav className="flex max-h-[calc(100vh-72px)] flex-col overflow-y-auto border-t border-rule px-4 pb-5 pt-2 md:hidden">
          {NAV.map((item) => {
            const key = item.mega;
            if (!key) {
              return (
                <Link key={item.href} href={item.href} className="border-b border-rule px-1 py-3.5 text-[0.95rem] font-medium text-ink" onClick={() => setOpen(false)}>
                  {item.label}
                </Link>
              );
            }
            const expanded = mobileSection === key;
            const links =
              key === "buy"
                ? [{ href: "/buy", title: "Browse all listings" }, ...CATEGORIES.map((c) => ({ href: `/buy/${c.id}`, title: c.name }))]
                : key === "sell"
                  ? SELL_CARDS.map((c) => ({ href: c.href, title: c.title }))
                  : RESOURCE_LINKS.map((c) => ({ href: c.href, title: c.title }));
            return (
              <div key={item.href} className="border-b border-rule">
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setMobileSection(expanded ? null : key)}
                  className="flex w-full items-center justify-between px-1 py-3.5 text-[0.95rem] font-medium text-ink"
                >
                  {item.label}
                  <ChevronDown size={16} className={clsx("text-ink-faint transition-transform", expanded && "rotate-180")} />
                </button>
                {expanded && (
                  <div className="grid grid-cols-2 gap-x-3 pb-3">
                    {links.map((l) => (
                      <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="truncate rounded-md px-1 py-1.5 text-sm text-ink-soft">
                        {l.title}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          <Link href="/valuation" className="border-b border-rule px-1 py-3.5 text-[0.95rem] font-medium text-ink" onClick={() => setOpen(false)}>
            Free Valuation
          </Link>
          {name ? (
            <div className="mt-4 flex flex-col gap-2">
              <p className="px-1 text-sm font-semibold text-ink">Hi, {name}</p>
              {isAdmin && (
                <Link href="/dashboard/admin" className="rounded-lg border border-rule-strong px-4 py-2.5 text-center text-sm font-semibold" onClick={() => setOpen(false)}>
                  Admin Dashboard
                </Link>
              )}
              <Link href="/dashboard/buyer" className="rounded-lg border border-rule-strong px-4 py-2.5 text-center text-sm font-semibold" onClick={() => setOpen(false)}>
                Buyer Dashboard
              </Link>
              <Link href="/dashboard/seller" className="rounded-lg border border-rule-strong px-4 py-2.5 text-center text-sm font-semibold" onClick={() => setOpen(false)}>
                Seller Dashboard
              </Link>
              <Link href="/dashboard/buyer/wishlist" className="rounded-lg border border-rule-strong px-4 py-2.5 text-center text-sm font-semibold" onClick={() => setOpen(false)}>
                Wishlist{wishlistCount > 0 ? ` (${wishlistCount})` : ""}
              </Link>
              <button type="button" onClick={handleLogOut} className="rounded-lg bg-ink px-4 py-2.5 text-center text-sm font-semibold text-white">
                Log out
              </button>
            </div>
          ) : name === null ? (
            <div className="mt-4 flex gap-2">
              <Link href="/login" className="flex-1 rounded-lg border border-rule-strong px-4 py-2.5 text-center text-sm font-semibold" onClick={() => setOpen(false)}>Log in</Link>
              <Link href="/register" className="flex-1 rounded-lg bg-brand px-4 py-2.5 text-center text-sm font-semibold text-white" onClick={() => setOpen(false)}>Register</Link>
            </div>
          ) : null}
        </nav>
      )}
    </header>
  );
}
