import { NextResponse } from "next/server";
import { answerQuestion } from "@/lib/assistant/search";

// Durqo Assistant answers (src/lib/assistant/search.ts). Only Durqo's own
// content is used; no third-party service.
export async function POST(req: Request) {
  let q = "";
  try {
    const body = (await req.json()) as { q?: unknown };
    q = typeof body.q === "string" ? body.q.slice(0, 300) : "";
  } catch {}
  if (!q.trim()) return NextResponse.json({ kind: "none", related: [] });
  return NextResponse.json(await answerQuestion(q));
}
