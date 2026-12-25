"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

// Dec 25, 2026: the "Copy post" page linked from the seller share-guide
// email (emails can't run scripts, so the email's Copy button opens this).
async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    // Older browsers: fall back to a hidden textarea.
    const ta = document.createElement("textarea");
    ta.value = value;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
    } catch {
      // The text is still visible to select by hand.
    }
    ta.remove();
  }
}

export default function SharePostCopy({ text, link, facebookUrl, whatsappUrl }: { text: string; link: string; facebookUrl: string; whatsappUrl: string }) {
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  async function copyLink() {
    await copyText(link);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2200);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Older browsers: fall back to a hidden textarea.
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } catch {
        // The text is still visible to select by hand.
      }
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  }

  return (
    <div>
      <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-ink-faint">Your listing link</div>
      <div className="flex gap-2">
        <input
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Your listing link"
          className="min-w-0 flex-1 rounded-xl border border-rule bg-paper-sunk px-3 py-3 text-sm font-semibold text-ink outline-none"
        />
        <button
          type="button"
          onClick={copyLink}
          className={`flex shrink-0 items-center gap-1.5 rounded-xl px-4 py-3 text-sm font-bold text-white transition-colors ${linkCopied ? "bg-emerald-700" : "bg-brand-strong hover:opacity-90"}`}
        >
          {linkCopied ? <Check size={16} strokeWidth={2.6} /> : <Copy size={16} />}
          {linkCopied ? "Copied" : "Copy link"}
        </button>
      </div>
      <div className="mb-2 mt-6 text-[11px] font-bold uppercase tracking-[0.12em] text-ink-faint">Ready-to-post text</div>
      <div className="whitespace-pre-wrap rounded-2xl border border-rule bg-paper-sunk p-5 text-justify text-[15px] leading-relaxed text-ink [hyphens:auto]">{text}</div>
      <button
        type="button"
        onClick={copy}
        className={`mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-4 text-base font-bold text-white transition-colors ${copied ? "bg-emerald-700" : "bg-brand hover:bg-brand-hover"}`}
      >
        {copied ? <Check size={20} strokeWidth={2.6} /> : <Copy size={20} />}
        {copied ? "Copied! Now paste it in your post" : "Copy post"}
      </button>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <a
          href={facebookUrl}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center rounded-xl bg-[#1877F2] px-4 py-3 text-sm font-bold text-white transition-opacity hover:opacity-90"
        >
          Share on Facebook
        </a>
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center rounded-xl bg-[#128C7E] px-4 py-3 text-sm font-bold text-white transition-opacity hover:opacity-90"
        >
          Share on WhatsApp
        </a>
      </div>
    </div>
  );
}
