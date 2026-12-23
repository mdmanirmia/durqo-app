"use client";

import { useRef } from "react";
import { Bold, Heading } from "lucide-react";

// Overview textarea with a small toolbar (Dec 23, 2026):
//  - B wraps the selected text in **…** so it shows bold on the listing page.
//  - H puts the selection (or current line) on its own line as a heading.
// Headings and "Label: value" lines are also bolded automatically.

type Props = {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  rows?: number;
};

export function OverviewEditor({ value, onChange, placeholder, className, rows = 5 }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);

  function apply(next: string, selStart: number, selEnd: number) {
    onChange(next);
    requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(selStart, selEnd);
    });
  }

  function makeBold() {
    const el = ref.current;
    if (!el) return;
    const { selectionStart: s, selectionEnd: e } = el;
    const sel = value.slice(s, e);
    if (sel.startsWith("**") && sel.endsWith("**") && sel.length > 4) {
      const inner = sel.slice(2, -2);
      apply(value.slice(0, s) + inner + value.slice(e), s, s + inner.length);
      return;
    }
    const word = sel || "bold text";
    apply(`${value.slice(0, s)}**${word}**${value.slice(e)}`, s + 2, s + 2 + word.length);
  }

  function makeHeading() {
    const el = ref.current;
    if (!el) return;
    let { selectionStart: s, selectionEnd: e } = el;
    if (s === e) {
      // No selection: use the whole current line.
      s = value.lastIndexOf("\n", s - 1) + 1;
      const nl = value.indexOf("\n", e);
      e = nl === -1 ? value.length : nl;
    }
    const title = value.slice(s, e).trim().replace(/[.:]$/, "") || "Heading";
    const before = value.slice(0, s).replace(/\s*$/, "");
    const after = value.slice(e).replace(/^\s*/, "");
    const pre = before ? `${before}\n\n` : "";
    const next = `${pre}${title}\n${after}`;
    apply(next, pre.length, pre.length + title.length);
  }

  const btn =
    "inline-flex h-7 items-center gap-1 rounded-md border border-rule bg-paper px-2 text-xs font-semibold text-ink-soft hover:border-brand-strong hover:text-ink";

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={makeBold} className={btn} title="Bold the selected text">
          <Bold size={13} /> Bold
        </button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={makeHeading} className={btn} title="Turn the line into a heading">
          <Heading size={13} /> Heading
        </button>
      </div>
      <textarea ref={ref} required rows={rows} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={className} />
      <p className="mt-1.5 text-xs text-ink-faint">
        Select text and press <span className="font-semibold">Bold</span>, or write it as <span className="font-mono">**text**</span>. A short line on its own (like
        &ldquo;Business Model&rdquo;) shows as a bold heading, and labels such as &ldquo;Business Name:&rdquo; are bolded automatically.
      </p>
    </div>
  );
}
