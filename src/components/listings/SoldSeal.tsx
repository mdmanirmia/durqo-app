// Dec 23, 2026 ("jei gulo sold oi gulote sundor kore Sold er seal dite
// chassi listing card e"): a rubber-stamp style seal laid over sold listing
// cards. Pure SVG, so it stays crisp at any size and needs no image file.
export default function SoldSeal({ size = 104, className = "" }: { size?: number; className?: string }) {
  const ink = "#047857"; // deep emerald: a sale is a success ("sold sold vab, gain gain vab")
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" className={className} role="img" aria-label="Sold">
      <defs>
        <path id="sold-seal-top" d="M 24 60 A 36 36 0 0 1 96 60" />
        <path id="sold-seal-bottom" d="M 22 60 A 38 38 0 0 0 98 60" />
        <linearGradient id="sold-seal-shine" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#10B981" stopOpacity="0.9" />
          <stop offset="1" stopColor="#047857" stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="57" fill="#fff" fillOpacity="0.92" />
      <g fill="none" stroke={ink}>
        <circle cx="60" cy="60" r="56" strokeWidth="3.2" />
        <circle cx="60" cy="60" r="50.5" strokeWidth="1.3" />
      </g>
      <g fill={ink} fontFamily="inherit" fontWeight="800">
        <text fontSize="10" letterSpacing="3">
          <textPath href="#sold-seal-top" startOffset="50%" textAnchor="middle">
            DURQO
          </textPath>
        </text>
        <text fontSize="10" letterSpacing="4">
          <textPath href="#sold-seal-bottom" startOffset="50%" textAnchor="middle" dominantBaseline="hanging">
            ★ ★ ★
          </textPath>
        </text>
      </g>
      {/* ribbon across the middle, wider than the seal like a real stamp */}
      <rect x="2" y="46" width="116" height="28" rx="3" fill={ink} />
      <rect x="2" y="46" width="116" height="28" rx="3" fill="url(#sold-seal-shine)" />
      <rect x="5" y="49" width="110" height="22" rx="2" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="0.8" />
      <text x="60" y="67" textAnchor="middle" fill="#fff" fontSize="18" fontWeight="900" letterSpacing="6" fontFamily="inherit">
        SOLD
      </text>
    </svg>
  );
}
