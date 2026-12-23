// Listing overview formatting (Dec 23, 2026).
//
// Sellers write the overview as plain text. Two ways to get bold text:
// 1. Manual: wrap words in **double asterisks** (the editor's "B" button
//    does this for the selected text).
// 2. Automatic: a short line on its own (a heading such as "Business Model"
//    or "WHAT THE BUSINESS DOES") and the label of a "Label: value" line
//    ("Business Name: LaunchPilot AI") are shown bold.
//
// Plain module (no "use client") so server pages and client cards can share it.

export type InlinePart = { text: string; bold: boolean };

export type OverviewBlock =
  | { kind: "heading"; parts: InlinePart[] }
  | { kind: "paragraph"; lines: InlinePart[][] };

const HEADING_MAX = 80;
const LABEL_RE = /^([^:\n*]{2,40}?):(\s+)(\S.*)$/;

/** Splits "**bold** text" into parts. Unclosed ** stays as literal text. */
export function parseInline(line: string): InlinePart[] {
  const parts: InlinePart[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    if (m.index > last) parts.push({ text: line.slice(last, m.index), bold: false });
    parts.push({ text: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < line.length) parts.push({ text: line.slice(last), bold: false });
  return parts;
}

function isHeadingLine(line: string): boolean {
  const t = line.trim().replace(/\*\*/g, "");
  if (!t || t.length > HEADING_MAX) return false;
  if (/[.!?,;]$/.test(t)) return false; // a finished sentence, not a heading
  if (/^https?:\/\//i.test(t) || /^www\./i.test(t)) return false;
  if (t.split(/\s+/).length > 12) return false;
  return true;
}

function lineParts(line: string): InlinePart[] {
  // "Label: value" → bold label (skipped when the seller already used **).
  if (!line.includes("**")) {
    const m = LABEL_RE.exec(line);
    if (m && !/https?$/i.test(m[1]) && m[1].split(/\s+/).length <= 5) {
      return [{ text: `${m[1]}:`, bold: true }, { text: `${m[2]}${m[3]}`, bold: false }];
    }
  }
  return parseInline(line);
}

export function parseOverview(text: string): OverviewBlock[] {
  const blocks: OverviewBlock[] = [];
  const paragraphs = text.replace(/\r\n?/g, "\n").split(/\n\s*\n/);
  for (const para of paragraphs) {
    const lines = para.split("\n").filter((l) => l.trim() !== "");
    if (!lines.length) continue;
    // A heading may sit directly above its text with no blank line between.
    let i = 0;
    if (lines.length === 1 && isHeadingLine(lines[0]) && !LABEL_RE.test(lines[0])) {
      blocks.push({ kind: "heading", parts: parseInline(lines[0].trim()) });
      continue;
    }
    if (lines.length > 1 && isHeadingLine(lines[0]) && !LABEL_RE.test(lines[0]) && !/^\s*(\d+[.)]|[-•*])\s/.test(lines[1])) {
      // Only treat the first line as a heading when what follows is prose.
      if (!isHeadingLine(lines[1]) || LABEL_RE.test(lines[1])) {
        blocks.push({ kind: "heading", parts: parseInline(lines[0].trim()) });
        i = 1;
      }
    }
    blocks.push({ kind: "paragraph", lines: lines.slice(i).map(lineParts) });
  }
  return blocks;
}

/** Plain text for cards, excerpts and meta descriptions: drops the ** markers. */
export function stripOverviewMarkup(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, "$1");
}
