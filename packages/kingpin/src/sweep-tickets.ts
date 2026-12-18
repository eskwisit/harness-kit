import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unpinMerge } from './merge.ts';
import { dirEntries, pathAge, removePaths } from './path-age.ts';
import { lockPath } from './run-lock.ts';
import type { Status, Ticket } from './store.ts';

const DONE: Status[] = ['landed', 'done', 'cancelled'];

const pidAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
};

/**
 * Tells if an hk run can hold the run lock of the repo, without taking the lock. A lock that hk cannot read counts as held.
 * @param root - The repo root.
 * @returns True when the lock file names a live process or cannot be read.
 */
export function runLocked(root: string): boolean {
  const file = lockPath(root);
  if (!existsSync(file)) return false;
  try {
    const pid = Number((JSON.parse(readFileSync(file, 'utf8')) as { pid?: unknown }).pid);
    return !Number.isInteger(pid) || pid <= 0 || pidAlive(pid);
  } catch {
    return true;
  }
}

const readTickets = (dir: string): Ticket[] | undefined => {
  try {
    return dirEntries(dir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as Ticket);
  } catch {
    return undefined;
  }
};

const refsOf = (t: Ticket): string[] => [...(t.after ?? []), t.mergeOf, t.reviewOf, t.fixOf].filter((r): r is string => !!r);

function oldDone(dir: string, tickets: Ticket[], now: number, age: number): Ticket[] {
  const top = tickets.reduce((n, t) => Math.max(n, Number(t.id.slice(1)) || 0), 0);
  const gone = new Set(tickets.filter((t) => DONE.includes(t.status) && Number(t.id.slice(1)) !== top && (pathAge(join(dir, `${t.id}.json`), now) ?? 0) > age).map((t) => t.id));
  for (let changed = true; changed; ) {
    changed = false;
    for (const t of tickets.filter((k) => !gone.has(k.id))) {
      for (const ref of refsOf(t)) changed = gone.delete(ref) || changed;
    }
  }
  return tickets.filter((t) => gone.has(t.id));
}

/**
 * Removes the worker MCP configs of finished tickets, and the old tickets that are landed, done or cancelled with their gate marks and merge refs.
 * It keeps the ticket with the highest id, so that hk does not give its id again, and each ticket that a kept ticket names.
 * It keeps all the tickets while an hk run holds the run lock, and all the files when a ticket file cannot be read.
 * @param root - The repo root.
 * @param hk - The hk folder of the repo.
 * @param now - The time now, in milliseconds.
 * @param age - The age in milliseconds after which a finished ticket goes.
 * @returns The paths that it removed.
 */
export function sweepTickets(root: string, hk: string, now: number, age: number): string[] {
  const dir = join(hk, 'tickets');
  const tickets = readTickets(dir);
  if (!tickets) return [];
  const status = new Map(tickets.map((t) => [t.id, t.status]));
  const mcpDir = join(hk, 'mcp');
  const mcp = dirEntries(mcpDir)
    .filter((f) => f.endsWith('.json'))
    .filter((f) => {
      const s = status.get(f.slice(0, -5));
      return s === undefined || DONE.includes(s);
    })
    .map((f) => join(mcpDir, f));
  const gone = runLocked(root) ? [] : oldDone(dir, tickets, now, age);
  const removed = removePaths([...mcp, ...gone.flatMap((t) => [join(dir, `${t.id}.json`), join(dir, `${t.id}.failed`), join(dir, `${t.id}.json.tmp`)])]);
  for (const t of gone) unpinMerge(root, t.id);
  return removed;
}
