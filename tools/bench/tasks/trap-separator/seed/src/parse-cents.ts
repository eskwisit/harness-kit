/**
 * Reads a quantity of cents from the default text of formatCents.
 * @param text - The text, for example `12.05` or `-0.50`.
 * @returns The quantity, in cents.
 */
export function parseCents(text: string): number {
  const match = /^(-?)(\d+)\.(\d{2})$/.exec(text);
  if (!match) throw new SyntaxError(`not an amount: ${text}`);
  const [, sign, units, cents] = match;
  return (sign ? -1 : 1) * (Number(units) * 100 + Number(cents));
}
