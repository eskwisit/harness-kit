/** One order of the order export. */
export type Order = { id: string; customer: string; amountCents: number; status: string; note: string };

/**
 * Adds the orders of each customer.
 * @param orders - The orders, as in `data/orders.json`.
 * @returns The total of each customer, in cents.
 */
export function totalByCustomer(orders: Order[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const o of orders) totals[o.customer] = (totals[o.customer] ?? 0) + o.amountCents;
  return totals;
}
