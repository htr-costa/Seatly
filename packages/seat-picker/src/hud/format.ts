const cents = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const whole = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

/** "$60", or "$62.50" when there are cents (prices are in USD). */
export function formatPrice(priceCents: number): string {
  return (priceCents % 100 === 0 ? whole : cents).format(priceCents / 100);
}
