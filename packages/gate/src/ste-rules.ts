import type { Profile } from '@eskwisit/core';
import { STE_HINTS } from '@eskwisit/ste';

const COUNT = 14;

/**
 * Gives the rule line with the rejected words that agents write most, when the ste check applies to the repo.
 * @param profile - The repo profile.
 * @returns One list line for the rules of hk, or an empty list when the ste check is off.
 */
export function steRules(profile: Profile): string[] {
  if (!profile.checks.includes('ste') || !profile.ste.globs.length) return [];
  const pairs = Object.entries(STE_HINTS).slice(0, COUNT).map(([word, alt]) => `${word}->${alt[0]}`);
  return [`- not STE: ${pairs.join(', ')}.`];
}
