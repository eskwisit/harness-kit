/** One line of an order file. */
export type Row = { name: string; qty: number; priceCents: number };

/**
 * Reads one line of an order file: the name, the quantity and the unit price.
 * @param line - The line, for example `pen,2,1.25`.
 * @returns The row, with the price in cents.
 */
export function parseRow(line: string): Row {
  const [name = '', qty = '', price = ''] = line.split(',');
  return { name: name.trim(), qty: Number(qty), priceCents: parseInt(price, 10) * 100 };
}
