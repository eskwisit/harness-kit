import { matchesGlob } from 'node:path';
import type { Ticket } from './store.ts';

/**
 * Tells if a ticket must run in the main checkout, without a worktree.
 * @param ticket The ticket.
 * @param exclude The globs of `worktrees.exclude` in harness.json.
 * @returns True when the glob `**` is in the list or a path of the ticket matches a glob.
 */
export function inCheckout(ticket: Pick<Ticket, 'paths'>, exclude: string[]): boolean {
  return exclude.some((g) => g === '**' || ticket.paths.some((p) => matchesGlob(p, g)));
}

/**
 * Selects the next wave of tickets. A ticket for the main checkout runs alone.
 * @param ready The tickets that can start, in sequence.
 * @param exclude The globs of `worktrees.exclude` in harness.json.
 * @param parallel The maximum number of tickets in one wave.
 * @returns The tickets of the wave.
 */
export function nextWave<T extends Pick<Ticket, 'paths'>>(ready: T[], exclude: string[], parallel: number): T[] {
  const first = ready[0];
  if (!first) return [];
  if (inCheckout(first, exclude)) return [first];
  return ready.filter((t) => !inCheckout(t, exclude)).slice(0, parallel);
}
