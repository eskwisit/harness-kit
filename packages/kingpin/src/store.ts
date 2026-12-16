import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Proof } from '@eskwisit/core';
import { git } from '@eskwisit/core';
import { role, type Profile } from '@eskwisit/core';

export type Status = 'draft' | 'todo' | 'running' | 'proved' | 'done' | 'failed' | 'blocked' | 'landed' | 'conflict' | 'merging' | 'cancelled';

export type Ticket = {
  id: string;
  role: string;
  goal: string;
  paths: string[];
  after: string[];
  status: Status;
  attempts: number;
  base?: string;
  proof?: Proof;
  report?: string;
  note?: string;
  lesson?: string;
  costUsd?: number;
  reviewOf?: string;
  fixOf?: string;
  merge?: { base: string; tree: string; change?: string };
  mergeOf?: string;
};

export const hkDir = (root: string) => join(git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']), 'hk');

/**
 * Tells if the gate of a ticket failed one time or more. `hk gate --ticket` writes the mark when it fails.
 * @param root - The main checkout.
 * @param id - The ticket id.
 * @returns True when the mark exists.
 */
export const gateFailed = (root: string, id: string) => existsSync(join(ticketDir(root), `${id}.failed`));

/**
 * Removes the gate failure mark of a ticket.
 * @param root - The main checkout.
 * @param id - The ticket id.
 */
export const clearGateFailed = (root: string, id: string) => rmSync(join(ticketDir(root), `${id}.failed`), { force: true });

/**
 * Gives the files that the last failed gate of a ticket named.
 * @param root - The main checkout.
 * @param id - The ticket id.
 * @returns The paths at the start of the finding lines, each one time.
 */
export function failedFiles(root: string, id: string): string[] {
  const file = join(ticketDir(root), `${id}.failed`);
  if (!existsSync(file)) return [];
  const paths = readFileSync(file, 'utf8').split('\n').map((l) => /^([^\s:]+\.[\w]+)(?::\d+)? \w+:/.exec(l)?.[1]).filter((p): p is string => !!p);
  return [...new Set(paths)];
}

const ticketDir = (root: string) => {
  const dir = join(hkDir(root), 'tickets');
  mkdirSync(dir, { recursive: true });
  return dir;
};

export function list(root: string): Ticket[] {
  return readdirSync(ticketDir(root))
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(ticketDir(root), f), 'utf8')) as Ticket)
    .sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
}

export function get(root: string, id: string): Ticket {
  const file = join(ticketDir(root), `${id}.json`);
  if (!existsSync(file)) throw new Error(`no ticket ${id}`);
  return JSON.parse(readFileSync(file, 'utf8')) as Ticket;
}

export function save(root: string, t: Ticket): Ticket {
  const file = join(ticketDir(root), `${t.id}.json`);
  writeFileSync(`${file}.tmp`, `${JSON.stringify(t, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
  return t;
}

const prefix = (glob: string) => glob.split(/[*?{[]/)[0] ?? '';

export function overlaps(a: string[], b: string[]): boolean {
  if (!a.length || !b.length) return true;
  return a.some((x) => b.some((y) => prefix(x).startsWith(prefix(y)) || prefix(y).startsWith(prefix(x))));
}

const OPEN: Status[] = ['draft', 'todo', 'running', 'proved', 'conflict'];
const MERGER_WAITS_FOR: Status[] = ['running', 'proved'];

type NewTicket = Pick<Ticket, 'role' | 'goal' | 'paths' | 'reviewOf' | 'fixOf' | 'merge' | 'mergeOf'> & { after?: string[]; draft?: boolean };

export function add(root: string, input: NewTicket, writes: boolean, profile?: Profile): Ticket {
  const all = list(root).filter((t) => role(t.role, profile).write.length > 0);
  const id = `T${list(root).reduce((n, t) => Math.max(n, Number(t.id.slice(1))), 0) + 1}`;
  const waits = input.merge ? MERGER_WAITS_FOR : OPEN;
  const clash = writes ? all.filter((t) => waits.includes(t.status) && t.id !== input.mergeOf && overlaps(t.paths, input.paths)).map((t) => t.id) : [];
  const after = [...new Set([...(input.merge ? [] : (input.after ?? [])), ...clash])];
  const link = { ...(input.reviewOf ? { reviewOf: input.reviewOf } : {}), ...(input.fixOf ? { fixOf: input.fixOf } : {}), ...(input.merge ? { merge: input.merge } : {}), ...(input.mergeOf ? { mergeOf: input.mergeOf } : {}) };
  return save(root, { id, role: input.role, goal: input.goal, paths: input.paths, after, status: input.draft ? 'draft' : 'todo', attempts: 0, ...link });
}
