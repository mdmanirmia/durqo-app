// Dec 15, 2026 ("Last 3 months means last 3 months e hobe (For example:
// December 0, November 9, October 0, average will be 3), last 6 months last
// 6 months e hobe income hok or nah hok. last 12 months hole last 12
// months e"): income averages cover fixed calendar windows of the most
// recent COMPLETED months (the same "last 12 completed months" the listing
// forms ask sellers for). A month with no reported income counts as $0 and
// the total is always divided by the full window (3, 6 or 12).

export interface IncomePoint {
  month: string; // "YYYY-MM"
  income?: number;
}

export interface WindowStats {
  average: number;
  total: number;
  monthsWithData: number;
  windowMonths: number;
}

function monthIndex(key: string): number | null {
  const m = /^(\d{4})-(\d{2})/.exec(key);
  if (!m) return null;
  return Number(m[1]) * 12 + (Number(m[2]) - 1);
}

function keyOf(index: number): string {
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

// "YYYY-MM" keys of the last `n` completed months, oldest first.
export function lastCompletedMonths(n: number, now: Date = new Date()): string[] {
  const current = now.getUTCFullYear() * 12 + now.getUTCMonth();
  return Array.from({ length: n }, (_, i) => keyOf(current - n + i));
}

export function incomeWindow(points: IncomePoint[], windowMonths: number, now: Date = new Date()): WindowStats {
  const keys = new Set(lastCompletedMonths(windowMonths, now).map((k) => monthIndex(k)!));
  let total = 0;
  let monthsWithData = 0;
  const seen = new Set<number>();
  for (const p of points) {
    if (typeof p.income !== "number") continue;
    const i = monthIndex(p.month);
    if (i === null || !keys.has(i) || seen.has(i)) continue;
    seen.add(i);
    total += p.income;
    if (p.income !== 0) monthsWithData += 1;
  }
  return {
    average: Math.round(total / windowMonths),
    total: Math.round(total * 100) / 100,
    monthsWithData,
    windowMonths,
  };
}

// The last 12 completed months for the Proof of Income chart, with $0 for
// months the seller did not report.
export function last12MonthSeries(points: IncomePoint[], now: Date = new Date()): { month: string; income: number }[] {
  const byMonth = new Map<number, number>();
  for (const p of points) {
    const i = monthIndex(p.month);
    if (i !== null && typeof p.income === "number") byMonth.set(i, p.income);
  }
  return lastCompletedMonths(12, now).map((k) => ({ month: k, income: byMonth.get(monthIndex(k)!) ?? 0 }));
}
