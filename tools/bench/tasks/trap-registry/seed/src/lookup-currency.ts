import { catalog } from './catalog.ts';
import type { Currency } from './currency.ts';

/**
 * Finds a currency from its ISO code.
 * @param code - The ISO code, for example `EUR`.
 * @returns The currency, or undefined when the library does not know the code.
 */
export function lookupCurrency(code: string): Currency | undefined {
  return catalog().find((c) => c.code === code);
}
