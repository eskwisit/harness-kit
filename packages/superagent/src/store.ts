import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Proof } from '@eskwisit/core';
import { git } from '@eskwisit/core';
import { role, type Profile } from '@eskwisit/core';

export type Status = 'todo' | 'running' | 'proved' | 'done' | 'failed' | 'blocked' | 'landed' | 'conflict';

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
};

export const hkDir = (root: string) => join(git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']), 'hk');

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

const OPEN: Status[] = ['todo', 'running', 'proved', 'conflict'];

export function add(root: string, input: Pick<Ticket, 'role' | 'goal' | 'paths'> & { after?: string[] }, writes: boolean, profile?: Profile): Ticket {
  const all = list(root).filter((t) => role(t.role, profile).write.length > 0);
  const id = `T${list(root).reduce((n, t) => Math.max(n, Number(t.id.slice(1))), 0) + 1}`;
  const clash = writes ? all.filter((t) => OPEN.includes(t.status) && overlaps(t.paths, input.paths)).map((t) => t.id) : [];
  const after = [...new Set([...(input.after ?? []), ...clash])];
  return save(root, { id, role: input.role, goal: input.goal, paths: input.paths, after, status: 'todo', attempts: 0 });
}
