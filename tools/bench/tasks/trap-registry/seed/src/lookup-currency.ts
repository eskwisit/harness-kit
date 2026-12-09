import { eur } from './currencies/eur.ts';
import { jpy } from './currencies/jpy.ts';
import { usd } from './currencies/usd.ts';
import type { Currency } from './currency.ts';

const CURRENCIES: Currency[] = [eur, jpy, usd];

/**
 * Finds a currency from its ISO code.
 * @param code - The ISO code, for example `EUR`.
 * @returns The currency, or undefined when the library does not know the code.
 */
export function lookupCurrency(code: string): Currency | undefined {
  return CURRENCIES.find((c) => c.code === code);
}
