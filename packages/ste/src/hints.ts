/** Approved replacements for the rejected words that agents write most, in order of frequency. */
export const STE_HINTS: Record<string, string[]> = {
  now: ['at this time'],
  still: ['continue to'],
  every: ['each', 'all'],
  both: ['each', 'all'],
  already: ['before'],
  per: ['for each', 'in'],
  need: ['must', 'necessary'],
  never: ['do not', 'not'],
  yet: ['but', 'at this time'],
  once: ['when', 'after'],
  any: ['a', 'each', 'all'],
  instead: ['as an alternative'],
  real: ['correct'],
  ready: ['prepared', 'complete'],
  over: ['more than', 'above', 'on'],
  via: ['through', 'with'],
  old: ['previous', 'expired'],
  exist: ['be', 'there is'],
  another: ['one more', 'a different'],
  way: ['procedure', 'method'],
  just: ['only', 'immediately'],
  design: ['make'],
  evidence: ['sign', 'indication'],
  outside: ['out of', 'external'],
  gap: ['space', 'distance'],
  lead: ['cause'],
  rest: ['remaining', 'other'],
  either: ['or', 'one of'],
  reason: ['cause'],
  even: ['also'],
  note: ['record', 'write'],
  place: ['put', 'position'],
  take: ['use', 'get', 'remove'],
  leave: ['keep', 'stay', 'let'],
};

/**
 * Gives a short line with the first replacements, for the context of an agent.
 * @param count - The number of words to show.
 * @returns The replacements, as `word -> alternative` pairs.
 */
export function hintLine(count = 16): string {
  return Object.entries(STE_HINTS)
    .slice(0, count)
    .map(([word, alt]) => `${word} -> ${alt[0]}`)
    .join(', ');
}
