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
 * Selects the tickets that can start now. A ticket for the main checkout runs alone, and the tickets after it wait for it.
 * @param ready The tickets that can start, in sequence, without the running tickets.
 * @param running The running tickets.
 * @param exclude The globs of `worktrees.exclude` in harness.json.
 * @param parallel The maximum number of running tickets.
 * @returns The tickets to start.
 */
export function nextStart<T extends Pick<Ticket, 'paths'>>(ready: T[], running: T[], exclude: string[], parallel: number): T[] {
  const first = ready[0];
  if (!first || running.some((t) => inCheckout(t, exclude))) return [];
  if (inCheckout(first, exclude)) return running.length ? [] : [first];
  return ready.filter((t) => !inCheckout(t, exclude)).slice(0, Math.max(0, parallel - running.length));
}
