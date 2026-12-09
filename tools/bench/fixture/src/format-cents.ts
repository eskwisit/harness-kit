/**
 * Writes a quantity of cents as a decimal text with two digits after the point.
 * @param cents - The quantity, in cents.
 * @returns The text, for example `12.05` or `-0.50`.
 */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}
