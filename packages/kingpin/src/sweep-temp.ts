import { existsSync, mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { hookDir, hookSessions, sessionAlive } from '@eskwisit/core';
import { capLog, rotateLog } from './cap-log.ts';
import { dirEntries, pathAge, removePaths } from './path-age.ts';
import { sessionIds } from './session-state.ts';
import { hkDir } from './store.ts';
import { oldLeftovers } from './old-leftovers.ts';
import { runLocked, sweepTickets } from './sweep-tickets.ts';

/** Options of `sweepTemp`: the time now, the temporary folder of the system, the age in days after which old files go, and `force` to ignore the hourly limit. */
export type SweepOptions = { now?: number; tmp?: string; days?: number; force?: boolean };

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const HOOK_EXT = ['.pending.json', '.pending', '.prompt', '.json'];

const warnId = (name: string, tmp: string): string => {
  const match = hookSessions(tmp).find((id) => id.replace(/[^A-Za-z0-9]/g, '_') === name);
  if (match) return match;
  const pi = /^pi_(\d+)_(\d+)$/.exec(name);
  return pi ? `pi-${pi[1]}-${pi[2]}` : name;
};

function sessionFiles(root: string, tmp: string, now: number, age: number): string[] {
  const hooks = hookDir(tmp);
  const mumble = join(resolve(root), '.hk', 'mumble');
  const found: { path: string; id: string }[] = [
    ...dirEntries(hooks).flatMap((f) => {
      const ext = HOOK_EXT.find((e) => f.endsWith(e) && f.length > e.length);
      return ext ? [{ path: join(hooks, f), id: f.slice(0, -ext.length) }] : [];
    }),
    ...dirEntries(tmp)
      .filter((f) => f.startsWith('hk-warn-') && f.length > 8)
      .map((f) => ({ path: join(tmp, f), id: warnId(f.slice(8), tmp) })),
    ...dirEntries(join(tmp, 'mumble')).map((f) => ({ path: join(tmp, 'mumble', f), id: f })),
    ...dirEntries(mumble)
      .filter((f) => f !== '.gitignore')
      .map((f) => ({ path: join(mumble, f), id: f })),
  ];
  return found.filter(({ path, id }) => (pathAge(path, now) ?? 0) > age && !sessionAlive(id, { now, tmp })).map((f) => f.path);
}

const nodeWrappers = (tmp: string, now: number): string[] =>
  dirEntries(tmp)
    .filter((f) => f.startsWith('hk-node-'))
    .map((f) => join(tmp, f))
    .filter((path) => (pathAge(path, now) ?? 0) > DAY);

function jobFiles(hk: string, now: number, age: number): string[] {
  const dir = join(hk, 'jobs');
  const jobs = new Map<string, string[]>();
  for (const f of dirEntries(dir)) {
    const m = /^(.+)\.(log|exit|offset)$/.exec(f);
    if (m) jobs.set(m[1]!, [...(jobs.get(m[1]!) ?? []), join(dir, f)]);
  }
  return [...jobs.entries()]
    .filter(([id, files]) => {
      const ended = existsSync(join(dir, `${id}.exit`)) || (pathAge(join(dir, `${id}.log`), now) ?? 0) > age;
      return ended && files.every((f) => (pathAge(f, now) ?? 0) > age);
    })
    .flatMap(([, files]) => files);
}

function landedTree(root: string, hk: string, now: number): string[] {
  const file = join(hk, 'sessions', 'landed.tree');
  if ((pathAge(file, now) ?? 0) <= DAY || sessionIds(root).length || runLocked(root)) return [];
  return [file];
}

const step = (run: () => string[]): string[] => {
  try {
    return run();
  } catch {
    return [];
  }
};

const throttled = (hk: string, now: number, force: boolean): boolean => {
  const stamp = join(hk, 'swept');
  const at = pathAge(stamp, now);
  if (!force && at !== undefined && at < HOUR) return true;
  writeFileSync(stamp, '');
  utimesSync(stamp, now / 1000, now / 1000);
  return false;
};

/**
 * Removes the temporary files of sessions, chats and hk runs that are over. It runs at most one time each hour for each repo, and never fails.
 * It also removes `hk-bench-*` folders older than the age and `*.kept-<time>` worktree folders older than 14 days. It keeps the files of a live session, of an open ticket, of a ticket that an open ticket names, and all the files that it does not know.
 * @param root - The repo root.
 * @param opts - The time now, the temporary folder, the age in days (7 by default), and `force` to ignore the hourly limit.
 * @returns The paths that it removed or cut.
 */
export function sweepTemp(root: string, opts: SweepOptions = {}): string[] {
  const now = opts.now ?? Date.now();
  const tmp = opts.tmp ?? tmpdir();
  const age = (opts.days ?? 7) * DAY;
  try {
    const hk = hkDir(root);
    mkdirSync(hk, { recursive: true });
    if (throttled(hk, now, !!opts.force)) return [];
    return [
      ...step(() => removePaths(sessionFiles(root, tmp, now, age))),
      ...step(() => removePaths(nodeWrappers(tmp, now))),
      ...step(() => removePaths(oldLeftovers(tmp, now, age))),
      ...step(() => sweepTickets(root, hk, now, age)),
      ...step(() => removePaths(jobFiles(hk, now, age))),
      ...step(() => removePaths(landedTree(root, hk, now))),
      ...step(() => capLog(join(hk, 'agents.jsonl'), join(hk, 'agent-cursors'))),
      ...step(() => capLog(join(hk, 'bus', 'log.jsonl'), join(hk, 'bus', 'cursors'))),
      ...step(() => rotateLog(join(hk, 'session-run.log'))),
    ];
  } catch {
    return [];
  }
}
