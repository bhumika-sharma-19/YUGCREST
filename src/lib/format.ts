const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function formatINR(amount: number): string {
  return inrFormatter.format(amount);
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return "—";
  return iso.slice(0, 10);
}
