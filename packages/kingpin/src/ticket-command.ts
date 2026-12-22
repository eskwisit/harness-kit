import { parseArgs } from 'node:util';
import { load, role as getRole, type CommandContext } from '@eskwisit/core';
import { queueMerge } from './merge.ts';
import { add, clearGateFailed, get, list, save, type Ticket } from './store.ts';

type Input = { values: Record<string, string | undefined>; ids: string[] };
type Sub = (root: string, input: Input, out: (line: string) => void) => void;

const csv = (v?: string) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);
const ENDED = ['landed', 'done'];

const one = (root: string, ids: string[]): Ticket => {
  if (!ids[0]) throw new Error('give a ticket id');
  return get(root, ids[0]);
};

const subs: Record<string, Sub> = {
  add: (root, { values }, out) => {
    if (!values['role'] || !values['goal']) throw new Error('give --role and --goal');
    const profile = load(root);
    const t = add(root, { role: values['role'], goal: values['goal'], paths: csv(values['paths']), after: csv(values['after']) }, getRole(values['role'], profile).write.length > 0, profile);
    out(`${t.id} ${t.role}${t.after.length ? ` after ${t.after.join(',')}` : ''}`);
  },
  merge: (root, { values }, out) => {
    if (!values['base'] || !values['tree'] || !values['goal']) throw new Error('give --base, --tree and --goal');
    const t = queueMerge(load(root), { base: values['base'], tree: values['tree'], goal: values['goal'], paths: csv(values['paths']) });
    out(t.id);
  },
  ls: (root, _input, out) => {
    for (const t of list(root)) out(`${t.id} ${t.role} ${t.status}${t.note ? `: ${t.note}` : ''} | ${t.goal}`);
  },
  show: (root, { ids }, out) => out(JSON.stringify(one(root, ids), null, 2)),
  reset: (root, { ids }, out) => {
    const t = one(root, ids);
    save(root, { ...t, status: 'todo', attempts: 0, proof: undefined, report: undefined, note: undefined, lesson: undefined });
    clearGateFailed(root, t.id);
    out(`${t.id} todo`);
  },
  ok: (root, { ids }, out) => {
    const drafts = ids.length ? ids.map((id) => get(root, id)) : list(root).filter((t) => t.status === 'draft');
    const wrong = drafts.find((t) => t.status !== 'draft');
    if (wrong) throw new Error(`${wrong.id} is ${wrong.status}, not draft`);
    if (!drafts.length) throw new Error('no draft tickets');
    for (const t of drafts) save(root, { ...t, status: 'todo' });
    out(`${drafts.map((t) => t.id).join(', ')} todo. Start them with: hk run --background. Then run hk run --wait until it ends.`);
  },
  cancel: (root, { ids }, out) => {
    const t = one(root, ids);
    if (ENDED.includes(t.status)) throw new Error(`${t.id} is ${t.status}`);
    save(root, { ...t, status: 'cancelled', note: 'cancelled by hk ticket cancel' });
    out(`${t.id} cancelled. A running worker stops in about 1 second and keeps its worktree. Start it again with: hk ticket reset ${t.id}`);
  },
};

/**
 * Runs `hk ticket <add|merge|ls|show|reset|ok|cancel>`.
 * @param args - The subcommand and its arguments.
 * @param ctx - The command context.
 * @returns The exit code.
 */
export function ticketCommand(args: string[], ctx: CommandContext): number {
  const [sub = '', ...rest] = args;
  const run = subs[sub];
  if (!run) throw new Error(`hk ticket <${Object.keys(subs).join('|')}>`);
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: { role: { type: 'string' }, goal: { type: 'string' }, paths: { type: 'string' }, after: { type: 'string' }, base: { type: 'string' }, tree: { type: 'string' } },
  });
  run(ctx.root(), { values, ids: positionals }, ctx.out);
  return 0;
}
