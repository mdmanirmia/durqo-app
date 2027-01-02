import QRCode from "qrcode";
import type { CertificateInput } from "@/lib/certificate";

// 2 Jan 2027 (owner: "design sundor korte hobe sale or purchase certificate
// er"): a formal, printable certificate (A4 landscape). Only the look
// changed (2 Jan: no tick marks, owner): the certified statements (buildCertificate lines) are shown
// unchanged, since the fingerprint is taken from that text.

const NAVY = "#0B1324";
const GREEN = "#10B981";
const GOLD = "#B08D57";

const stamp = (iso: string) => new Date(iso).toISOString().replace("T", " ").slice(0, 16) + " UTC";

const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

// 2 Jan 2027 (owner: "goal seal ta fake lagse"): a gold foil seal like a
// printed certificate's: scalloped rim, engraved rings, embossed lettering
// and two ribbon tails.
function Seal({ year }: { year: string }) {
  const points = 64;
  const rim = Array.from({ length: points * 2 }, (_, i) => {
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? 94 : 86;
    return `${(110 + Math.cos(a) * r).toFixed(2)},${(110 + Math.sin(a) * r).toFixed(2)}`;
  }).join(" ");
  const ticks = Array.from({ length: 90 }, (_, i) => {
    const a = (i / 90) * Math.PI * 2;
    return <line key={i} x1={110 + Math.cos(a) * 50} y1={110 + Math.sin(a) * 50} x2={110 + Math.cos(a) * 53} y2={110 + Math.sin(a) * 53} stroke="#7A5A22" strokeWidth="0.8" opacity="0.7" />;
  });
  return (
    <svg viewBox="0 0 220 270" width="128" height="157" aria-label="Durqo seal">
      <defs>
        <radialGradient id="seal-gold" cx="38%" cy="32%" r="75%">
          <stop offset="0%" stopColor="#FBEFC8" />
          <stop offset="35%" stopColor="#E2C27A" />
          <stop offset="70%" stopColor="#B8923F" />
          <stop offset="100%" stopColor="#8A6526" />
        </radialGradient>
        <linearGradient id="seal-face" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F4DFA6" />
          <stop offset="50%" stopColor="#D4B062" />
          <stop offset="100%" stopColor="#A47C34" />
        </linearGradient>
        <linearGradient id="seal-ribbon" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#13213D" />
          <stop offset="100%" stopColor="#0B1324" />
        </linearGradient>
        <filter id="seal-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="2.2" floodColor="#3B2A0A" floodOpacity="0.35" />
        </filter>
        <path id="seal-text" d="M110,110 m-66,0 a66,66 0 1,1 132,0 a66,66 0 1,1 -132,0" />
      </defs>
      {/* ribbon tails */}
      <path d="M78 170 L60 262 L80 248 L96 266 L108 178 Z" fill="url(#seal-ribbon)" />
      <path d="M142 170 L160 262 L140 248 L124 266 L112 178 Z" fill="url(#seal-ribbon)" />
      <path d="M86 176 L72 250" stroke="#10B981" strokeWidth="3" opacity="0.9" />
      <path d="M134 176 L148 250" stroke="#10B981" strokeWidth="3" opacity="0.9" />
      {/* foil body */}
      <g filter="url(#seal-shadow)">
        <polygon points={rim} fill="url(#seal-gold)" stroke="#8A6526" strokeWidth="0.8" />
        <circle cx="110" cy="110" r="80" fill="url(#seal-face)" stroke="#8A6526" strokeWidth="1" />
      </g>
      <circle cx="110" cy="110" r="76" fill="none" stroke="#FFF6DA" strokeWidth="0.8" opacity="0.7" />
      <circle cx="110" cy="110" r="55" fill="none" stroke="#7A5A22" strokeWidth="1.2" />
      <circle cx="110" cy="110" r="47" fill="none" stroke="#7A5A22" strokeWidth="0.8" />
      {ticks}
      <text fill="#5E4415" fontSize="12" fontWeight="700" letterSpacing="3" fontFamily="Georgia, 'Times New Roman', serif">
        <textPath href="#seal-text" startOffset="0">DURQO MARKETPLACE ★ CERTIFIED TRANSFER ★</textPath>
      </text>
      {/* embossed centre */}
      <text x="110" y="108" textAnchor="middle" fill="#FFF6DA" fontSize="24" fontWeight="700" letterSpacing="2" fontFamily="Georgia, serif" opacity="0.6" transform="translate(0.8 0.8)">DURQO</text>
      <text x="110" y="108" textAnchor="middle" fill="#5E4415" fontSize="24" fontWeight="700" letterSpacing="2" fontFamily="Georgia, serif">DURQO</text>
      <line x1="84" y1="116" x2="136" y2="116" stroke="#7A5A22" strokeWidth="0.8" />
      <text x="110" y="132" textAnchor="middle" fill="#5E4415" fontSize="12" fontWeight="700" letterSpacing="3" fontFamily="Georgia, serif">{year}</text>
    </svg>
  );
}

function Corner({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 60 60" width="60" height="60" className={`absolute ${className}`} aria-hidden>
      <path d="M2 58 V14 Q2 2 14 2 H58" fill="none" stroke={GOLD} strokeWidth="2" />
      <path d="M10 58 V20 Q10 10 20 10 H58" fill="none" stroke={GOLD} strokeWidth="1" />
      <circle cx="14" cy="14" r="3" fill={GOLD} />
    </svg>
  );
}

export default async function CertificateSheet({
  input,
  lines,
  verifyCode,
  textHash,
  issuedAt,
  version,
  intact,
  origin = "https://www.durqo.com",
  signedBySeller = null,
  signedByBuyer,
}: {
  input: CertificateInput;
  lines: string[];
  verifyCode: string;
  textHash: string;
  issuedAt: string;
  version: string;
  intact: boolean;
  /** Site the QR code opens (the test site's certificates are only in the test database). */
  origin?: string;
  /** When the seller handed over the assets (last item submitted in the Transfer Room). */
  signedBySeller?: string | null;
  /** When the buyer approved the handover. */
  signedByBuyer: string;
}) {
  const verifyUrl = `${origin}/verify/${verifyCode}`;
  const verifyLabel = `${origin.replace(/^https?:\/\/(www\.)?/, "")}/verify/${verifyCode}`;
  const qr = await QRCode.toString(verifyUrl, { type: "svg", margin: 0, color: { dark: NAVY, light: "#0000" } });
  const year = new Date(input.completedAt).getUTCFullYear().toString();
  const details: [string, string][] = [
    ["Date of transfer", longDate(input.completedAt)],
    ["Category", input.category || "Online business"],
    ["Reference", input.reference],
    ["Certificate no.", verifyCode],
  ];

  return (
    <article
      className="cert-sheet relative mx-auto overflow-hidden bg-[#FBF8F2] text-left"
      style={{ color: NAVY, aspectRatio: "297 / 210", fontFamily: "Roboto, Helvetica, sans-serif" }}
    >
      {/* guilloche-style background */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.07]" aria-hidden>
        <defs>
          <pattern id="cert-wave" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M0 20 Q10 0 20 20 T40 20" fill="none" stroke={NAVY} strokeWidth="0.8" />
            <path d="M0 30 Q10 10 20 30 T40 30" fill="none" stroke={GREEN} strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#cert-wave)" />
      </svg>

      {/* frame */}
      <div className="absolute inset-[2.2%] border-[3px]" style={{ borderColor: NAVY }} />
      <div className="absolute inset-[3.2%] border" style={{ borderColor: GOLD }} />
      <Corner className="left-[3.2%] top-[3.2%]" />
      <Corner className="right-[3.2%] top-[3.2%] rotate-90" />
      <Corner className="bottom-[3.2%] right-[3.2%] rotate-180" />
      <Corner className="bottom-[3.2%] left-[3.2%] -rotate-90" />

      <div className="relative flex h-full flex-col px-[8%] py-[5.5%]">
        {/* header */}
        <header className="flex items-start justify-between">
          <div>
            <p className="text-[26px] font-extrabold leading-none tracking-tight">
              durqo<span style={{ color: GREEN }}>.</span>
            </p>
            <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.22em] opacity-70">Marketplace for online businesses</p>
          </div>
          <div className="text-right text-[10px] leading-4 [&_p]:!text-right">
            <p className="font-semibold uppercase tracking-[0.18em] opacity-70">Certificate no.</p>
            <p className="text-[14px] font-bold tracking-[0.12em]">{verifyCode}</p>
          </div>
        </header>

        {/* title */}
        <div className="mt-[2.2%] text-center [&_p]:!text-center">
          <p className="text-[10px] font-semibold uppercase tracking-[0.35em]" style={{ color: GOLD }}>
            Ownership of an online business
          </p>
          <h1 className="mt-1 text-[40px] leading-tight" style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>
            Certificate of Transfer
          </h1>
          <div className="mx-auto mt-2 flex w-[40%] items-center gap-3">
            <span className="h-px flex-1" style={{ background: GOLD }} />
            <span className="h-2 w-2 rotate-45" style={{ background: GREEN }} />
            <span className="h-px flex-1" style={{ background: GOLD }} />
          </div>
          <p className="mt-3 text-[12px] italic opacity-80" style={{ fontFamily: "Georgia, serif" }}>
            This certifies that ownership of
          </p>
          <p className="mt-1 text-[26px] font-bold leading-tight" style={{ fontFamily: "Georgia, serif" }}>
            {input.businessTitle}
          </p>
          {input.businessUrl && <p className="mt-0.5 text-[11px] font-medium" style={{ color: "#047857" }}>{input.businessUrl}</p>}
          <p className="mt-2 text-[12px] italic opacity-80" style={{ fontFamily: "Georgia, serif" }}>
            was transferred through Durqo
          </p>
        </div>

        {/* parties */}
        <div className="mx-auto mt-[2%] grid w-[82%] grid-cols-[1fr_auto_1fr] items-end gap-6 text-center [&_p]:!text-center">
          {[
            ["From (seller)", input.sellerName],
            null,
            ["To (buyer and new owner)", input.buyerName],
          ].map((p, i) =>
            p ? (
              <div key={i}>
                <p className="text-[19px] font-semibold leading-tight" style={{ fontFamily: "Georgia, serif" }}>{p[1]}</p>
                <div className="mx-auto mt-1.5 h-px w-full" style={{ background: NAVY, opacity: 0.35 }} />
                <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.2em] opacity-70">{p[0]}</p>
                <p className="mt-0.5 text-[8.5px] italic opacity-75" style={{ fontFamily: "Georgia, serif" }}>
                  {i === 0
                    ? signedBySeller
                      ? `Signed electronically by handing over the assets, ${stamp(signedBySeller)}`
                      : "Signed electronically by handing over the assets in the Durqo Transfer Room"
                    : `Signed electronically by approving the handover, ${stamp(signedByBuyer)}`}
                </p>
              </div>
            ) : (
              <div key={i} className="pb-5 text-[20px]" style={{ color: GOLD }}>→</div>
            ),
          )}
        </div>
        {input.namesVerified && (
          <p className="mt-1.5 !text-center text-[9.5px] font-semibold" style={{ color: "#047857" }}>
            Both names verified by Durqo from government ID
          </p>
        )}

        {/* details */}
        <div className="mx-auto mt-[2%] grid w-[88%] grid-cols-4 border-y py-2 text-center [&_p]:!text-center" style={{ borderColor: `${GOLD}99` }}>
          {details.map(([k, v]) => (
            <div key={k} className="px-2">
              <p className="text-[8.5px] font-semibold uppercase tracking-[0.18em] opacity-60">{k}</p>
              <p className="mt-0.5 text-[11.5px] font-semibold">{v}</p>
            </div>
          ))}
        </div>

        {/* certified statement + seal + verification */}
        <div className="mt-[2%] grid flex-1 grid-cols-[1fr_auto_auto] items-end gap-6">
          <div className="text-[8.6px] leading-[1.45] opacity-85 [&_p]:!text-left">
            <p className="mb-1 text-[8.5px] font-bold uppercase tracking-[0.18em] opacity-70">Certified statement</p>
            {lines.map((l) => (
              <p key={l} className="mb-0.5">{l}</p>
            ))}
            <div className="mt-3 w-[62%]">
              <p className="text-[15px] italic leading-none" style={{ fontFamily: "Georgia, serif" }}>Durqo Marketplace Inc.</p>
              <div className="mt-1 h-px" style={{ background: NAVY, opacity: 0.4 }} />
              <p className="mt-1 text-[8.5px] font-semibold uppercase tracking-[0.16em] opacity-70">Issuer · St. John&rsquo;s, NL, Canada · Issued {longDate(issuedAt)}</p>
            </div>
          </div>
          <div className="pb-1">
            <Seal year={year} />
          </div>
          <div className="w-[120px] pb-1 text-center [&_p]:!text-center">
            <div className="mx-auto h-[84px] w-[84px] rounded bg-white p-1.5 shadow-[0_0_0_1px_rgba(176,141,87,0.6)]" dangerouslySetInnerHTML={{ __html: qr }} />
            <p className="mt-1.5 text-[8px] font-semibold uppercase tracking-[0.14em] opacity-70">Scan to verify</p>
            <p className="break-all text-[8.5px] font-bold">{verifyLabel}</p>
          </div>
        </div>

        {!intact && <p className="mt-1 !text-center text-[10px] font-bold text-red-700">Warning: this certificate&rsquo;s text does not match its record.</p>}
        <p className="mt-2 break-all !text-center text-[7px] leading-3 opacity-55">
          Fingerprint (SHA-256) {textHash} · Template {version} · If the fingerprint matches the record at durqo.com/verify, this certificate has not been changed.
        </p>
      </div>
    </article>
  );
}
