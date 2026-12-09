/**
 * Divides a quantity of cents into parts that are almost equal.
 * @param totalCents - The quantity to divide, in cents.
 * @param parts - The number of parts.
 * @returns The parts, in cents.
 */
export function splitEvenly(totalCents: number, parts: number): number[] {
  return Array.from({ length: parts }, () => Math.floor(totalCents / parts));
}
