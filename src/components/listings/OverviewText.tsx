import { Fragment } from "react";
import { parseOverview, type InlinePart } from "@/lib/overview-format";

// Renders a listing overview with headings and bold labels (see
// src/lib/overview-format.ts). Body text stays justified (Dec 23, 2026).

function Inline({ parts }: { parts: InlinePart[] }) {
  return (
    <>
      {parts.map((p, i) =>
        p.bold ? (
          <strong key={i} className="font-semibold text-ink">
            {p.text}
          </strong>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </>
  );
}

export function OverviewText({ text }: { text: string }) {
  const blocks = parseOverview(text);
  return (
    <div className="space-y-4 leading-relaxed text-ink-soft [overflow-wrap:anywhere]">
      {blocks.map((b, i) =>
        b.kind === "heading" ? (
          <h3 key={i} className={`text-[15px] font-semibold text-ink ${i > 0 ? "pt-2" : ""}`}>
            <Inline parts={b.parts} />
          </h3>
        ) : (
          <p key={i} className="text-justify hyphens-auto [text-wrap:pretty]">
            {b.lines.map((line, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                <Inline parts={line} />
              </Fragment>
            ))}
          </p>
        ),
      )}
    </div>
  );
}
