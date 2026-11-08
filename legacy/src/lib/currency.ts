// Multi-currency helpers. Prices stored in minor units + currency code.
const rates: Record<string, number> = { INR: 1, USD: 0.012, AED: 0.044 };
export function convert(minor: number, from: string, to: string): number {
  const f = rates[from] ?? 1;
  const t = rates[to] ?? 1;
  return Math.round((minor / f) * t);
}
export function formatMoney(minor: number, currency: string, locale = 'en-IN'): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(minor / 100);
}
