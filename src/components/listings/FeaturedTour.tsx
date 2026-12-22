"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Check, CreditCard, Globe, Heart, Home, LayoutGrid, MousePointer2, Search, Sparkles } from "lucide-react";
import { CATEGORY_MAP } from "@/lib/categories";
import { CATEGORY_ICONS } from "@/lib/category-icons";
import { fmtUSD } from "@/lib/format";
import { FEATURED_DAYS, FEATURED_PRICE_USD } from "@/lib/featured-config";

// Dec 21, 2026 (owner, pointing at the homepage DealTour: "ei rokom vabe
// video akare dekhano jai kiba dekho"): a short looping, video-like tour of
// how Featured works, built in code like DealTour (src/components/home/
// DealTour.tsx) and reusing its animations. The card in it is the seller's
// own listing (name, category, price as typed). It's an illustration: no
// invented view counts or results.
const STEPS = [
  { icon: Check, url: "durqo.com/dashboard/seller/listings/new", title: "Tick Featured" },
  { icon: CreditCard, url: "durqo.com/dashboard/seller/feature", title: "Pay in BDT or USD" },
  { icon: Home, url: "durqo.com", title: "Featured on the homepage" },
  { icon: LayoutGrid, url: "durqo.com/buy", title: "First on the marketplace" },
] as const;

// The two "where it shows" scenes run longer so they're easy to take in
// (owner: "valo kore dekahba je home page e featured listing e dekhano
// hosse and marketplace er first e dekhano hosse").
const SCENE_MS = [3000, 3200, 4600, 4600];

type CardInfo = { title: string; categoryId: string; price: number };

function Skel({ w, className = "" }: { w: string; className?: string }) {
  return <span className={`block h-2 rounded-full bg-[#E2E8F0] ${className}`} style={{ width: w }} />;
}

function MiniCard({ info, featured, className = "", style }: { info?: CardInfo; featured?: boolean; className?: string; style?: React.CSSProperties }) {
  const Icon = (info && CATEGORY_ICONS[info.categoryId]) || Globe;
  return (
    <div className={`relative ${featured ? "pt-2" : ""} ${className}`} style={style}>
      {featured && (
        <span className="absolute left-2.5 top-0 z-10 inline-flex items-center gap-1 rounded-full bg-[#0B1324] px-2 py-[3px] text-[0.45rem] font-extrabold uppercase tracking-[0.14em] text-[#FCD34D] shadow-[0_4px_10px_-4px_rgba(11,19,36,0.6)]">
          <Sparkles size={7} /> Featured
        </span>
      )}
      <div className={`overflow-hidden rounded-lg bg-white ${featured ? "border-[1.5px] border-[#F59E0B] shadow-[0_10px_24px_-14px_rgba(217,119,6,0.7)]" : "border border-[#E2E8F0]"}`}>
        <span className={`block h-[2px] ${featured ? "bg-[#F59E0B]" : "bg-[#CBD5E1]"}`} />
        <div className="flex items-center justify-between border-b border-[#EEF1F4] px-2 py-1.5">
          <span className="flex min-w-0 items-center gap-1 text-[0.45rem] font-semibold uppercase tracking-wide text-[#94A3B8]">
            <Icon size={9} className="shrink-0 text-[#64748B]" />
            <span className="truncate">{info ? (CATEGORY_MAP[info.categoryId]?.name ?? "Category") : "Category"}</span>
          </span>
          <Heart size={8} className="shrink-0 text-[#94A3B8]" />
        </div>
        <div className="px-2 pb-2 pt-1.5">
          {info ? (
            <div className="truncate text-[0.62rem] font-bold text-[#0F172A]">{info.title}</div>
          ) : (
            <Skel w="70%" className="h-2 bg-[#CBD5E1]" />
          )}
          <Skel w="90%" className="mt-1.5 h-1.5" />
          <div className="mt-2 flex items-center justify-between border-t border-[#EEF1F4] pt-1.5">
            {info ? <span className="text-[0.6rem] font-extrabold text-[#0F172A]">{info.price > 0 ? fmtUSD(info.price) : "$0"}</span> : <Skel w="34%" className="h-2 bg-[#CBD5E1]" />}
            <span className="flex items-center gap-0.5 rounded bg-[#0B1324] px-1 py-0.5 text-[0.42rem] font-semibold text-white">
              View <ArrowUpRight size={6} />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function Pointer({ label, className = "", delay = "700ms" }: { label: string; className?: string; delay?: string }) {
  return (
    <span className={`dq-pop pointer-events-none absolute z-20 flex flex-col items-center ${className}`} style={{ animationDelay: delay }}>
      <span className="whitespace-nowrap rounded-full bg-[#F59E0B] px-2 py-[3px] text-[0.55rem] font-extrabold text-[#451A03] shadow-[0_6px_14px_-6px_rgba(217,119,6,0.8)]">
        {label}
      </span>
      <span className="dq-bob mt-0.5 text-[0.7rem] leading-none text-[#F59E0B]">&#9660;</span>
    </span>
  );
}

function SceneTick() {
  return (
    <div className="relative h-full">
      <div className="mb-2.5 space-y-1.5">
        <Skel w="40%" className="h-2.5 bg-[#CBD5E1]" />
        <Skel w="85%" />
        <Skel w="70%" />
      </div>
      <div className="dq-pop relative mt-4 flex gap-2.5 rounded-xl border-[1.5px] border-[#FCD34D] bg-white p-3 pt-4" style={{ animationDelay: "80ms" }}>
        <span className="absolute -top-2.5 left-3 inline-flex items-center gap-1 rounded-full bg-[#0B1324] px-2 py-[3px] text-[0.5rem] font-extrabold uppercase tracking-[0.14em] text-[#FCD34D]">
          <Sparkles size={8} /> Featured
        </span>
        <span className="dq-tour-check mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border-[1.5px] border-[#94A3B8] text-white">
          <Check size={10} strokeWidth={3.5} />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-[0.7rem] font-bold text-[#0F172A]">
            Feature this listing on the homepage
            <span className="rounded-full bg-[#FCD34D] px-1.5 py-0.5 text-[0.55rem] font-bold text-[#451A03]">
              ${FEATURED_PRICE_USD} / {FEATURED_DAYS} days
            </span>
          </div>
          <Skel w="95%" className="mt-1.5 h-1.5" />
          <Skel w="65%" className="mt-1 h-1.5" />
        </div>
      </div>
      <MousePointer2 size={18} className="dq-tour-cursor-tick absolute fill-[#0B1324] text-white drop-shadow" />
    </div>
  );
}

function ScenePay() {
  return (
    <div className="mx-auto flex h-full max-w-[300px] flex-col justify-center gap-2.5">
      <div className="text-[0.55rem] font-bold uppercase tracking-[0.1em] text-[#94A3B8]">Choose your currency</div>
      <div className="flex gap-1 rounded-lg bg-[#E7EBF0] p-1">
        <span className="dq-tour-select flex flex-1 items-center justify-center gap-1.5 rounded-md bg-white py-1.5 text-[0.65rem] font-bold text-[#0F172A]">
          <span className="grid h-4 w-4 place-items-center rounded-full bg-[#10B981] text-[0.5rem] text-white">৳</span> BDT
        </span>
        <span className="flex flex-1 items-center justify-center gap-1.5 py-1.5 text-[0.65rem] font-bold text-[#94A3B8]">
          <span className="grid h-4 w-4 place-items-center rounded-full bg-[#E2E8F0] text-[0.5rem] text-[#64748B]">$</span> USD
        </span>
      </div>
      <div className="dq-pop rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[0.6rem] text-[#64748B]" style={{ animationDelay: "250ms" }}>
        <span className="font-bold text-[#0F172A]">bKash, Nagad, Rocket, card or bank</span> through SSLCommerz, or any card in USD
      </div>
      <div className="dq-pop rounded-lg bg-[#10B981] py-2 text-center text-[0.68rem] font-bold text-white" style={{ animationDelay: "400ms" }}>
        Pay and feature my listing
      </div>
      <div className="dq-tour-toast flex items-center justify-center gap-1.5 rounded-lg bg-[#ECFDF5] py-1.5 text-[0.62rem] font-bold text-[#047857]">
        <Check size={11} strokeWidth={3} /> Payment received. You&rsquo;re Featured!
      </div>
    </div>
  );
}

function SceneHome({ info }: { info: CardInfo }) {
  return (
    <div className="h-full">
      {/* A sliver of the homepage hero, so it reads as durqo.com's front page. */}
      <div className="mb-2.5 flex items-center justify-between rounded-lg bg-[#0B1324] px-3 py-2">
        <span className="text-[0.6rem] font-extrabold text-white">
          durqo<span className="text-[#10B981]">.</span>
        </span>
        <span className="flex gap-1.5">
          <Skel w="28px" className="h-1.5 bg-white/25" />
          <Skel w="28px" className="h-1.5 bg-white/25" />
          <Skel w="28px" className="h-1.5 bg-white/25" />
        </span>
      </div>
      <div className="mb-0.5 text-[0.5rem] font-bold uppercase tracking-[0.12em] text-[#10B981]">Homepage &middot; Featured listings</div>
      <div className="mb-8 text-[0.8rem] font-extrabold text-[#0F172A]">Businesses gaining attention</div>
      <div className="relative grid grid-cols-3 gap-2">
        <Pointer label="Your listing" className="-top-8 left-[16.6%] -translate-x-1/2" />
        <MiniCard info={info} featured className="dq-pop dq-tour-glow rounded-lg" style={{ animationDelay: "200ms, 900ms" }} />
        <MiniCard featured className="dq-pop opacity-60" style={{ animationDelay: "320ms" }} />
        <MiniCard featured className="dq-pop opacity-60" style={{ animationDelay: "440ms" }} />
      </div>
    </div>
  );
}

function SceneMarket({ info }: { info: CardInfo }) {
  return (
    <div className="h-full">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[0.72rem] font-extrabold text-[#0F172A]">Businesses for sale</span>
        <span className="flex h-5 items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-1.5 text-[0.5rem] text-[#94A3B8]">
          <Search size={8} /> Search
        </span>
      </div>
      <div className="dq-pop relative rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-2 pt-2.5" style={{ animationDelay: "120ms" }}>
        <div className="mb-7 flex items-center gap-1 text-[0.55rem] font-bold text-[#0F172A]">
          <Sparkles size={9} className="text-[#F59E0B]" /> Featured listings
          <span className="ml-auto rounded-full bg-[#0B1324] px-1.5 py-[2px] text-[0.45rem] font-bold uppercase tracking-wider text-[#FCD34D]">Shown first</span>
        </div>
        <div className="relative grid grid-cols-3 gap-2">
          <Pointer label="Your listing" className="-top-8 left-[16.6%] -translate-x-1/2" delay="600ms" />
          <MiniCard info={info} featured className="dq-tour-glow rounded-lg" style={{ animationDelay: "0ms, 700ms" }} />
          <MiniCard featured className="opacity-60" />
          <MiniCard featured className="opacity-60" />
        </div>
      </div>
      <div className="mt-1.5 text-[0.45rem] font-semibold uppercase tracking-wider text-[#94A3B8]">All other listings</div>
      <div className="mt-1 grid grid-cols-3 gap-2 opacity-40">
        <MiniCard />
        <MiniCard />
        <MiniCard />
      </div>
    </div>
  );
}

export default function FeaturedTour({ title, categoryId, price }: { title: string; categoryId: string; price: number }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const info: CardInfo = { title: title.trim() || "Your business", categoryId, price };

  useEffect(() => {
    if (paused) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % STEPS.length), SCENE_MS[index]);
    return () => window.clearTimeout(id);
  }, [paused, index]);

  const step = STEPS[index];
  const StepIcon = step.icon;
  const scene =
    index === 0 ? <SceneTick /> : index === 1 ? <ScenePay /> : index === 2 ? <SceneHome info={info} /> : <SceneMarket info={info} />;

  return (
    <div className="relative w-full max-w-[520px] pb-6" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="relative overflow-hidden rounded-2xl border border-rule bg-[#F7F8FA] shadow-[0_30px_60px_-36px_rgba(11,19,36,0.45)]" aria-hidden>
        <div className="flex h-9 items-center gap-1.5 border-b border-[#E2E8F0] bg-white px-3">
          <span className="h-2 w-2 rounded-full bg-[#F87171]" />
          <span className="h-2 w-2 rounded-full bg-[#FBBF24]" />
          <span className="h-2 w-2 rounded-full bg-[#34D399]" />
          <span className="ml-2 flex h-6 min-w-0 flex-1 items-center overflow-hidden rounded-full bg-[#EEF1F4] px-2.5 text-[0.6rem] text-[#64748B]">
            <span key={step.url} className="dq-scene-in truncate">{step.url}</span>
          </span>
          <span className="mono rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[0.55rem] font-bold text-[#92400E]">
            {index + 1} / {STEPS.length}
          </span>
        </div>
        <div className="h-[2px] bg-[#EEF1F4]">
          <span key={`${index}-${paused}`} className={`block h-full bg-[#F59E0B] ${paused ? "w-full" : "dq-progress"}`} style={{ animationDuration: `${SCENE_MS[index]}ms` }} />
        </div>
        <div className="h-[278px] p-4">
          <div key={index} className="dq-scene-in h-full">
            {scene}
          </div>
        </div>
      </div>
      <div
        key={`chip-${index}`}
        className="dq-pop absolute bottom-0 left-4 flex items-center gap-2 rounded-xl border border-rule bg-paper-raised py-1.5 pl-1.5 pr-3 shadow-[0_14px_28px_-16px_rgba(11,19,36,0.4)]"
        aria-hidden
      >
        <span className="grid h-6 w-6 place-items-center rounded-lg bg-[#F59E0B] text-white">
          <StepIcon size={12} />
        </span>
        <span className="text-[0.72rem] font-semibold text-ink">{step.title}</span>
      </div>
      <span className="sr-only">
        How Featured works: tick Featured, pay in BDT or USD, your listing shows in Featured listings on the homepage and at the top of the marketplace.
      </span>
    </div>
  );
}
