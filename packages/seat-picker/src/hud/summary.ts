import type { PickedSeat } from "../interaction/picked-seat";
import { formatPrice } from "./format";

/** Count, total and the one-line label shown in the summary bar. */
export function summarizeSelection(seats: readonly PickedSeat[]): {
  count: number;
  totalCents: number;
  label: string;
} {
  const count = seats.length;
  const totalCents = seats.reduce((sum, s) => sum + s.priceCents, 0);
  if (count === 0) return { count, totalCents, label: "No seats selected" };
  return {
    count,
    totalCents,
    label: `${count} ${count === 1 ? "seat" : "seats"} · ${formatPrice(totalCents)}`,
  };
}
