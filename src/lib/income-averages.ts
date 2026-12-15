// Dec 15, 2026 ("Income average calculation vul mone hosse. last 3 months,
// 6 months 12 months calculation thik nei"): income averages are taken
// over calendar months, counting back from the seller's latest reported
// month, not over the last N entries (a listing with Oct 2025 and Sep 2026
// used to show both in its "Last 3 Month Average"). Months the seller did
// not report are left out rather than counted as $0, and callers show how
// many months the figure is based on.

export interface IncomePoint {
  month: string; // "YYYY-MM"
  income?: number;
}

export interface WindowStats {
  average: number | undefined;
  total: number;
  monthsWithData: number;
  windowMonths: number;
}

function monthIndex(key: string): number | null {
  const m = /^(\d{4})-(\d{2})/.exec(key);
  if (!m) return null;
  return Number(m[1]) * 12 + (Number(m[2]) - 1);
}

export function latestReportedMonth(points: IncomePoint[]): number | null {
  let latest: number | null = null;
  for (const p of points) {
    if (typeof p.income !== "number") continue;
    const i = monthIndex(p.month);
    if (i !== null && (latest === null || i > latest)) latest = i;
  }
  return latest;
}

// The `windowMonths` calendar months ending at the latest reported month.
export function incomeWindow(points: IncomePoint[], windowMonths: number): WindowStats {
  const end = latestReportedMonth(points);
  if (end === null) return { average: undefined, total: 0, monthsWithData: 0, windowMonths };
  const start = end - windowMonths + 1;
  const byMonth = new Map<number, number>();
  for (const p of points) {
    if (typeof p.income !== "number") continue;
    const i = monthIndex(p.month);
    if (i !== null && i >= start && i <= end) byMonth.set(i, p.income);
  }
  const values = [...byMonth.values()];
  const total = values.reduce((a, b) => a + b, 0);
  return {
    average: values.length ? Math.round(total / values.length) : undefined,
    total: Math.round(total * 100) / 100,
    monthsWithData: values.length,
    windowMonths,
  };
}
