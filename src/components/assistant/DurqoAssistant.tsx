"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MessageCircle, X, Send, ArrowUpRight, UserRound, CheckCircle2 } from "lucide-react";
import { GREETING_RE, SUGGESTED_IDS, entryById, matchQuestion, type AssistantEntry, type AssistantLink } from "@/lib/assistant/knowledge";
import { submitContactForm } from "@/app/contact/actions";

// Durqo Assistant (Dec 23, 2026): a live-chat style helper that answers only
// from Durqo's own published help content (src/lib/assistant/knowledge.ts).
// No third-party chat or AI service: matching runs here in the browser. When
// it can't answer, "Talk to a person" sends the message to support@durqo.com
// through the same server action as the contact page.

type NewMsg =
  | { from: "user"; text: string }
  | { from: "bot"; text: string; title?: string; links?: AssistantLink[]; related?: AssistantEntry[]; notFound?: boolean };
type Msg = NewMsg & { id: number };

const HIDDEN_PREFIXES = ["/dashboard/admin", "/dashboard/messages", "/checkout"];
const suggested = SUGGESTED_IDS.map((id) => entryById(id)).filter((e): e is AssistantEntry => !!e);

export default function DurqoAssistant() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [human, setHuman] = useState<"closed" | "form" | "sending" | "sent">("closed");
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [formError, setFormError] = useState("");
  const [thinking, setThinking] = useState(false);
  const nextId = useRef(1);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, human]);

  if (HIDDEN_PREFIXES.some((p) => pathname.startsWith(p))) return null;

  function push(m: NewMsg) {
    const id = nextId.current++;
    setMsgs((prev) => [...prev, { ...m, id }]);
  }

  function answer(entry: AssistantEntry, asked: string) {
    push({ from: "user", text: asked });
    const related = matchQuestion(entry.q + " " + entry.keys.slice(0, 3).join(" "))
      .map((m) => m.entry)
      .filter((e) => e.id !== entry.id)
      .slice(0, 2);
    push({ from: "bot", text: entry.a, title: entry.q, links: entry.links, related });
  }

  async function ask(raw: string) {
    const q = raw.trim();
    if (!q || thinking) return;
    setInput("");
    push({ from: "user", text: q });
    if (GREETING_RE.test(q)) {
      push({ from: "bot", text: "Hi! Ask me anything about buying or selling on Durqo, or pick a question below." });
      return;
    }
    // Answers come from Durqo's own pages via /api/assistant
    // (src/lib/assistant/search.ts).
    setThinking(true);
    try {
      const res = await fetch("/api/assistant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q }) });
      const data = (await res.json()) as
        | { kind: "answer"; title: string; text: string; links: AssistantLink[]; related: { id: string }[] }
        | { kind: "none"; related: { id: string }[] };
      const related = data.related.map((r) => entryById(r.id)).filter((e): e is AssistantEntry => !!e);
      if (data.kind === "answer") {
        push({ from: "bot", title: data.title, text: data.text, links: data.links, related });
      } else {
        push({ from: "bot", notFound: true, text: "I couldn't find that on Durqo's website. You can try asking another way, or send your question to our team.", related });
      }
    } catch {
      // Offline fallback: the hand-written entries only.
      const best = matchQuestion(q)[0];
      if (best && best.score >= 2) push({ from: "bot", title: best.entry.q, text: best.entry.a, links: best.entry.links });
      else push({ from: "bot", notFound: true, text: "I couldn't find that right now. You can send your question to our team." });
    } finally {
      setThinking(false);
    }
  }

  async function sendToHuman(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    if (!form.name.trim() || !form.email.trim() || !form.message.trim()) {
      setFormError("Please fill in your name, email and message.");
      return;
    }
    setHuman("sending");
    try {
      await submitContactForm({ name: form.name, email: form.email, subject: "Durqo Assistant question", message: form.message });
      setHuman("sent");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Something went wrong. Please email support@durqo.com.");
      setHuman("form");
    }
  }

  const chip =
    "rounded-full border border-rule bg-paper-raised px-3 py-1.5 text-left text-[0.8rem] font-medium text-ink-soft transition-colors hover:border-brand-strong hover:text-ink";

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Durqo Assistant"
          className={`fixed right-5 z-[60] flex items-center gap-2 rounded-full bg-[#0b1324] py-3 pl-3.5 pr-4 text-sm font-semibold text-white shadow-[0_16px_36px_-12px_rgba(11,19,36,0.7)] transition-transform hover:-translate-y-0.5 sm:right-6 ${pathname.startsWith("/dashboard") ? "bottom-24 md:bottom-6" : "bottom-5 sm:bottom-6"}`}
        >
          <span className="relative grid h-7 w-7 place-items-center rounded-full bg-brand">
            <MessageCircle size={16} aria-hidden />
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-300 ring-2 ring-[#0b1324]" aria-hidden />
          </span>
          <span className="hidden sm:inline">Ask Durqo</span>
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="Durqo Assistant"
          className="fixed inset-x-0 bottom-0 z-[60] flex h-[85vh] flex-col overflow-hidden rounded-t-2xl border border-rule bg-paper-raised shadow-[0_24px_60px_-20px_rgba(11,19,36,0.45)] sm:inset-x-auto sm:bottom-6 sm:right-6 sm:h-[600px] sm:max-h-[calc(100vh-7rem)] sm:w-[390px] sm:rounded-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 bg-[#0b1324] px-4 py-3.5 text-white">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand font-display text-sm font-bold">d.</span>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-tight">Durqo Assistant</p>
                <p className="flex items-center gap-1.5 text-[0.72rem] text-white/60">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden /> Answers from Durqo&rsquo;s own website
                </p>
              </div>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white">
              <X size={18} />
            </button>
          </div>

          {/* Messages */}
          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-[#F7F8FA] px-4 py-4">
            <div className="max-w-[88%] rounded-2xl rounded-tl-md bg-paper-raised px-3.5 py-2.5 text-sm leading-relaxed text-ink shadow-[0_1px_2px_rgba(11,19,36,0.06)] ring-1 ring-rule">
              Hi! I&rsquo;m the Durqo Assistant. Ask me anything about Durqo (buying, selling, fees, payments, payouts, Featured and more) or pick a question:
            </div>
            {msgs.length === 0 && (
              <div className="flex flex-wrap gap-2">
                {suggested.map((e) => (
                  <button key={e.id} type="button" className={chip} onClick={() => answer(e, e.q)}>
                    {e.q}
                  </button>
                ))}
              </div>
            )}

            {msgs.map((m) =>
              m.from === "user" ? (
                <div key={m.id} className="ml-auto max-w-[85%] rounded-2xl rounded-tr-md bg-[#0b1324] px-3.5 py-2.5 text-sm leading-relaxed text-white">
                  {m.text}
                </div>
              ) : (
                <div key={m.id} className="space-y-2">
                  <div className="max-w-[92%] rounded-2xl rounded-tl-md bg-paper-raised px-3.5 py-2.5 text-sm leading-relaxed text-ink shadow-[0_1px_2px_rgba(11,19,36,0.06)] ring-1 ring-rule">
                    {m.title && <p className="mb-1 text-[0.72rem] font-semibold uppercase tracking-wide text-ink-faint">{m.title}</p>}
                    <p>{m.text}</p>
                    {m.links && m.links.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                        {m.links.map((l) => (
                          <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="inline-flex items-center gap-0.5 text-[0.8rem] font-semibold text-brand-hover hover:underline">
                            {l.label} <ArrowUpRight size={13} aria-hidden />
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                  {(m.related?.length ?? 0) > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {m.related!.map((e) => (
                        <button key={e.id} type="button" className={chip} onClick={() => answer(e, e.q)}>
                          {e.q}
                        </button>
                      ))}
                    </div>
                  )}
                  {m.notFound && human === "closed" && (
                    <button
                      type="button"
                      onClick={() => setHuman("form")}
                      className="inline-flex items-center gap-1.5 rounded-full bg-brand px-3.5 py-1.5 text-[0.8rem] font-semibold text-white hover:bg-brand-hover"
                    >
                      <UserRound size={14} aria-hidden /> Talk to a person
                    </button>
                  )}
                </div>
              )
            )}

            {thinking && (
              <div className="flex w-16 items-center justify-center gap-1 rounded-2xl rounded-tl-md bg-paper-raised px-3.5 py-3 ring-1 ring-rule" aria-label="Searching">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-ink-faint" style={{ animationDelay: `${i * 120}ms` }} />
                ))}
              </div>
            )}

            {(human === "form" || human === "sending") && (
              <form onSubmit={sendToHuman} className="space-y-2 rounded-2xl bg-paper-raised p-3.5 ring-1 ring-rule">
                <p className="text-sm font-semibold text-ink">Send a message to our team</p>
                <p className="text-xs text-ink-faint">We reply by email, usually within 3 hours.</p>
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Your name"
                  className="w-full rounded-lg border border-rule-strong px-3 py-2 text-sm focus:border-brand focus:outline-none"
                />
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="Your email"
                  className="w-full rounded-lg border border-rule-strong px-3 py-2 text-sm focus:border-brand focus:outline-none"
                />
                <textarea
                  rows={3}
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  placeholder="Your question"
                  className="w-full resize-none rounded-lg border border-rule-strong px-3 py-2 text-sm focus:border-brand focus:outline-none"
                />
                {formError && <p className="text-xs text-[#B91C1C]">{formError}</p>}
                <div className="flex items-center gap-2">
                  <button type="submit" disabled={human === "sending"} className="rounded-lg bg-[#0b1324] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
                    {human === "sending" ? "Sending…" : "Send"}
                  </button>
                  <button type="button" onClick={() => setHuman("closed")} className="px-2 py-2 text-sm text-ink-soft hover:text-ink">
                    Cancel
                  </button>
                </div>
              </form>
            )}
            {human === "sent" && (
              <div className="flex items-start gap-2 rounded-2xl bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800 ring-1 ring-emerald-200">
                <CheckCircle2 size={17} className="mt-0.5 shrink-0" aria-hidden />
                <span>Message sent. We&rsquo;ll reply to your email, usually within 3 hours. A copy is on its way to your inbox.</span>
              </div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
            className="border-t border-rule bg-paper-raised p-3"
          >
            <div className="flex items-center gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask a question…"
                aria-label="Ask a question"
                className="h-11 min-w-0 flex-1 rounded-xl border border-rule-strong bg-paper-raised px-3.5 text-sm text-ink placeholder:text-ink-faint focus:border-brand focus:outline-none"
              />
              <button type="submit" aria-label="Send" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand text-white hover:bg-brand-hover">
                <Send size={17} />
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between text-[0.7rem] text-ink-faint">
              <span>Answers from across durqo.com</span>
              {human === "closed" && (
                <button type="button" onClick={() => setHuman("form")} className="font-semibold text-ink-soft hover:text-ink">
                  Talk to a person
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </>
  );
}
