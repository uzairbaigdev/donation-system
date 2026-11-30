export function formatCompactNumber(value: number, options?: { prefix?: string }): string {
  const prefix = options?.prefix ?? "";
  const absolute = Math.abs(value);
  let formatted: string;

  if (absolute >= 1_000_000_000) {
    formatted = `${stripTrailingZero(value / 1_000_000_000)}B`;
  } else if (absolute >= 1_000_000) {
    formatted = `${stripTrailingZero(value / 1_000_000)}M`;
  } else if (absolute >= 1_000) {
    formatted = `${stripTrailingZero(value / 1_000)}K`;
  } else {
    formatted = new Intl.NumberFormat("en-PK", { maximumFractionDigits: 0 }).format(value);
  }

  return prefix ? `${prefix} ${formatted}` : formatted;
}

function stripTrailingZero(value: number): string {
  const decimals = Number.isInteger(value) ? 0 : 1;
  return value.toFixed(decimals).replace(/\.0$/, "");
}
