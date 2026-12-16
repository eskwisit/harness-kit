import { writeTree } from '@eskwisit/core';
import { readLanded } from './session-state.ts';

/**
 * Tells whether the main checkout still matches what `hk run` expects, or only changed by a session landing.
 * @param root The main checkout.
 * @param expected The tree that `hk run` last saw.
 * @returns The tree of the main checkout to expect from now on, or null when something else changed it.
 */
export function acceptedTree(root: string, expected: string): string | null {
  const current = writeTree(root);
  return current === expected || current === readLanded(root) ? current : null;
}

/**
 * Logs that the main checkout changed while workers ran.
 * @param log Receives the line.
 * @returns False, so a settle step can return it.
 */
export function stopChanged(log: (line: string) => void): false {
  log('stop: the checkout changed while workers ran. Check it, then run hk run again.');
  return false;
}
