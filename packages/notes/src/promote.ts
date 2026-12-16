import { hkCommand, load } from '@eskwisit/core';
import { fileOf, PROMOTE_AT, type Gotcha } from './gotcha.ts';
import { list } from './store.ts';

/** The maximum number of promotion lines at the start of a session. */
export const MAX_PROMOTE_LINES = 5;

/**
 * Finds the gotchas that came back often enough to be a lint rule or a test.
 * @param root - The repo root.
 * @returns The gotchas with {@link PROMOTE_AT} or more seen counts, the most seen first.
 */
export const candidates = (root: string): Gotcha[] => list(root).filter((g) => g.seen >= PROMOTE_AT).sort((a, b) => b.seen - a.seen);

/**
 * Makes the line that tells the agent to promote one gotcha.
 * @param g - The gotcha.
 * @param hk - The hk command of the repo.
 * @returns The line.
 */
export function promoteLine(g: Gotcha, hk: string): string {
  const file = fileOf(g.scope, g.type);
  const words = (g.text.split('->')[0] ?? '').split(/["`$\\]/)[0]?.trim().slice(0, 40).trim() ?? '';
  return `gotcha seen ${g.seen} times (${file}): ${g.text}. Make it a lint rule or a test, then run: ${hk} notes rm ${file} "${words}"`;
}

/**
 * Makes the promotion lines for the start of a session.
 * @param root - The repo root.
 * @param limit - The maximum number of lines.
 * @returns One line for each candidate.
 */
export function promoteLines(root: string, limit = MAX_PROMOTE_LINES): string[] {
  const found = candidates(root);
  if (!found.length) return [];
  const hk = hkCommand(load(root));
  return found.slice(0, limit).map((g) => promoteLine(g, hk));
}
