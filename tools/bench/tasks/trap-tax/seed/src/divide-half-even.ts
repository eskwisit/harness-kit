/**
 * Divides two integers and rounds the result to the nearest integer. A result in the middle goes to the even integer.
 * @param numerator - The integer to divide.
 * @param denominator - The positive integer to divide by.
 * @returns The rounded result.
 */
export function divideHalfEven(numerator: number, denominator: number): number {
  const quotient = Math.floor(numerator / denominator);
  const twice = 2 * (numerator - quotient * denominator);
  if (twice !== denominator) return twice > denominator ? quotient + 1 : quotient;
  return quotient % 2 === 0 ? quotient : quotient + 1;
}
