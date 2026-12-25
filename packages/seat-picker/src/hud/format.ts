import type { SectionSummary } from "@seatly/venue-core";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** "$180.00" from a price in cents (USD, see plan decision). */
export function formatPrice(cents: number): string {
  return usd.format(cents / 100);
}

/** "Lower North 2 · $180.00 · 312 free", or "sold out" when nothing is free. */
export function formatSectionTooltip(s: SectionSummary): string {
  const availability = s.freeCount === 0 ? "sold out" : `${s.freeCount} free`;
  return `${s.name} · ${formatPrice(s.priceCents)} · ${availability}`;
}

/** "Row 8 · Seat 14 · $180.00", plus "Accessible" and "Unavailable" when they apply. */
export function formatSeatTooltip(
  seat: { row: number; number: number; priceCents: number; accessible: boolean },
  available: boolean,
): string {
  const parts = [`Row ${seat.row}`, `Seat ${seat.number}`, formatPrice(seat.priceCents)];
  if (seat.accessible) parts.push("Accessible");
  if (!available) parts.push("Unavailable");
  return parts.join(" · ");
}
