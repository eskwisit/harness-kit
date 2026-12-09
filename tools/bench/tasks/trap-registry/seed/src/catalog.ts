import { isEnabled } from './config/is-enabled.ts';
import * as currencies from './currencies/index.ts';
import type { Currency } from './currency.ts';

/**
 * Gives the currencies that the library can use.
 * @returns The currencies whose feature is on.
 */
export function catalog(): Currency[] {
  return Object.values(currencies).filter((c) => isEnabled(`currency${c.code}`));
}
