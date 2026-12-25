import type { SeatInfo, SectionSummary } from "@seatly/venue-core";
import { formatPrice } from "../hud/format";

/** "Lower North 2, $180.00, 312 free" (or "sold out"). */
export function announceSection(s: SectionSummary): string {
  const free = s.freeCount === 0 ? "sold out" : `${s.freeCount} free`;
  return `${s.name}, ${formatPrice(s.priceCents)}, ${free}`;
}

/** "Row 8, seat 14, $180.00, available" plus ", accessible" for accessible seats. */
export function announceSeat(s: SeatInfo, selected: boolean, available: boolean): string {
  const state = !available ? "unavailable" : selected ? "selected" : "available";
  const parts = [`Row ${s.row}`, `seat ${s.number}`, formatPrice(s.priceCents), state];
  if (s.accessible) parts.push("accessible");
  return parts.join(", ");
}
