// Dec 23, 2026 ("jei gulo sold oi gulote sundor kore Sold er seal dite
// chassi listing card e"; v2 "aro sundor"): an award-style rosette seal with
// a swallow-tail ribbon, in Durqo green so a sale reads as a success
// ("sold sold vab, gain gain vab"). Pure SVG: crisp at any size, no image file.
import { useId } from "react";

const ROSETTE = "M 57.00 4.42 Q 60.00 2.00 63.00 4.42 Q 65.99 6.84 69.45 5.15 Q 72.91 3.45 75.29 6.48 Q 77.67 9.50 81.42 8.62 Q 85.17 7.74 86.81 11.22 Q 88.46 14.70 92.31 14.68 Q 96.16 14.65 97.00 18.41 Q 97.83 22.17 101.59 23.00 Q 105.35 23.84 105.32 27.69 Q 105.30 31.54 108.78 33.19 Q 112.26 34.83 111.38 38.58 Q 110.50 42.33 113.52 44.71 Q 116.55 47.09 114.85 50.55 Q 113.16 54.01 115.58 57.00 Q 118.00 60.00 115.58 63.00 Q 113.16 65.99 114.85 69.45 Q 116.55 72.91 113.52 75.29 Q 110.50 77.67 111.38 81.42 Q 112.26 85.17 108.78 86.81 Q 105.30 88.46 105.32 92.31 Q 105.35 96.16 101.59 97.00 Q 97.83 97.83 97.00 101.59 Q 96.16 105.35 92.31 105.32 Q 88.46 105.30 86.81 108.78 Q 85.17 112.26 81.42 111.38 Q 77.67 110.50 75.29 113.52 Q 72.91 116.55 69.45 114.85 Q 65.99 113.16 63.00 115.58 Q 60.00 118.00 57.00 115.58 Q 54.01 113.16 50.55 114.85 Q 47.09 116.55 44.71 113.52 Q 42.33 110.50 38.58 111.38 Q 34.83 112.26 33.19 108.78 Q 31.54 105.30 27.69 105.32 Q 23.84 105.35 23.00 101.59 Q 22.17 97.83 18.41 97.00 Q 14.65 96.16 14.68 92.31 Q 14.70 88.46 11.22 86.81 Q 7.74 85.17 8.62 81.42 Q 9.50 77.67 6.48 75.29 Q 3.45 72.91 5.15 69.45 Q 6.84 65.99 4.42 63.00 Q 2.00 60.00 4.42 57.00 Q 6.84 54.01 5.15 50.55 Q 3.45 47.09 6.48 44.71 Q 9.50 42.33 8.62 38.58 Q 7.74 34.83 11.22 33.19 Q 14.70 31.54 14.68 27.69 Q 14.65 23.84 18.41 23.00 Q 22.17 22.17 23.00 18.41 Q 23.84 14.65 27.69 14.68 Q 31.54 14.70 33.19 11.22 Q 34.83 7.74 38.58 8.62 Q 42.33 9.50 44.71 6.48 Q 47.09 3.45 50.55 5.15 Q 54.01 6.84 57.00 4.42 Z";

export default function SoldSeal({ size = 104, className = "" }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  const g = `seal-g-${id}`;
  const rib = `seal-r-${id}`;
  const top = `seal-t-${id}`;
  const bot = `seal-b-${id}`;
  const deep = "#047857";
  return (
    <svg width={size} height={size} viewBox="-6 0 132 120" className={className} role="img" aria-label="Sold">
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#34D399" />
          <stop offset="0.55" stopColor="#10B981" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
        <linearGradient id={rib} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0E9F6E" />
          <stop offset="1" stopColor="#065F46" />
        </linearGradient>
        <path id={top} d="M 27 60 A 33 33 0 0 1 93 60" />
        <path id={bot} d="M 25 60 A 35 35 0 0 0 95 60" />
      </defs>

      {/* rosette edge */}
      <path d={ROSETTE} fill={`url(#${g})`} />
      {/* white face with a stitched ring */}
      <circle cx="60" cy="60" r="47" fill="#fff" />
      <circle cx="60" cy="60" r="43" fill="none" stroke={deep} strokeWidth="1.1" strokeDasharray="2.2 2.4" />

      <g fill={deep} fontFamily="inherit" fontWeight="800">
        <text fontSize="9.5" letterSpacing="3.2">
          <textPath href={`#${top}`} startOffset="50%" textAnchor="middle">
            DURQO
          </textPath>
        </text>
        <text fontSize="8.5" letterSpacing="4">
          <textPath href={`#${bot}`} startOffset="50%" textAnchor="middle" dominantBaseline="hanging">
            ★ ★ ★
          </textPath>
        </text>
      </g>

      {/* swallow-tail ribbon across the middle */}
      <path d="M -4 47 L 10 47 L 10 75 L -4 75 L 2 61 Z" fill="#065F46" />
      <path d="M 124 47 L 110 47 L 110 75 L 124 75 L 118 61 Z" fill="#065F46" />
      <path d="M 10 47 L 14 50 L 14 72 L 10 75 Z" fill="#064E3B" />
      <path d="M 110 47 L 106 50 L 106 72 L 110 75 Z" fill="#064E3B" />
      <rect x="13" y="45" width="94" height="30" rx="2.5" fill={`url(#${rib})`} />
      <rect x="15.5" y="47.5" width="89" height="25" rx="1.8" fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="0.7" strokeDasharray="1.6 1.6" />
      <text x="60" y="66.4" textAnchor="middle" fill="#fff" fontSize="17.5" fontWeight="900" letterSpacing="5.5" fontFamily="inherit">
        SOLD
      </text>
    </svg>
  );
}
