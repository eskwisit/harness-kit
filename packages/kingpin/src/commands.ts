import { parseArgs } from 'node:util';
import { load, type Command, type CommandContext } from '@eskwisit/core';
import { busCommand } from './bus-command.ts';
import { plan } from './plan.ts';
import { run } from './run.ts';
import { role as getRole } from '@eskwisit/core';
import { add, clearGateFailed, get, list, save } from './store.ts';
import type { Host } from './host.ts';

const csv = (v?: string) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);
function int(name: string, value: string | undefined, fallback: number, min: number): number {
  const n = value === undefined ? fallback : Number(value);
  if (!Number.isInteger(n) || n < min) throw new Error(`--${name} must be an integer >= ${min}`);
  return n;
}

const hostOf = (v?: string): Host => (v === 'pi' || process.env['HK_HOST'] === 'pi' ? 'pi' : 'claude');

const planCommand: Command = async (args, ctx) => {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { host: { type: 'string' } } });
  const made = await plan(load(ctx.root()), positionals.join(' '), hostOf(values.host));
  for (const t of made) ctx.out(`${t.id} ${t.role} [${t.paths.join(', ')}]${t.after.length ? ` after ${t.after.join(',')}` : ''}: ${t.goal}`);
  return 0;
};

const runCommand: Command = async (args, ctx) => {
  const { values } = parseArgs({
    args,
    options: { host: { type: 'string' }, parallel: { type: 'string' }, retries: { type: 'string' }, timeout: { type: 'string' } },
  });
  const profile = load(ctx.root());
  const ok = await run(profile, {
    host: hostOf(values.host),
    parallel: int('parallel', values.parallel, profile.run.parallel, 1),
    retries: int('retries', values.retries, profile.run.retries, 0),
    timeoutMin: int('timeout', values.timeout, profile.run.timeout, 1),
    cli: ctx.cli,
    log: ctx.out,
  });
  return ok ? 0 : 1;
};

/** The hk subcommands of the kingpin harness. */
export const commands: Record<string, Command> = { ticket: (args, ctx) => ticket(args, ctx), plan: planCommand, run: runCommand, bus: busCommand };

function ticket(args: string[], ctx: CommandContext): number {
  const [sub, ...rest] = args;
  const r = ctx.root();
  const out = ctx.out;
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: { role: { type: 'string' }, goal: { type: 'string' }, paths: { type: 'string' }, after: { type: 'string' } },
  });
  if (sub === 'add') {
    if (!values.role || !values.goal) throw new Error('give --role and --goal');
    const profile = load(r);
    const t = add(r, { role: values.role, goal: values.goal, paths: csv(values.paths), after: csv(values.after) }, getRole(values.role, profile).write.length > 0, profile);
    out(`${t.id} ${t.role}${t.after.length ? ` after ${t.after.join(',')}` : ''}`);
    return 0;
  }
  if (sub === 'ls') {
    for (const t of list(r)) out(`${t.id} ${t.role} ${t.status}${t.note ? `: ${t.note}` : ''} | ${t.goal}`);
    return 0;
  }
  if (sub === 'show') {
    out(JSON.stringify(get(r, positionals[0] ?? ''), null, 2));
    return 0;
  }
  if (sub === 'reset') {
    const t = get(r, positionals[0] ?? '');
    save(r, { ...t, status: 'todo', attempts: 0, proof: undefined, report: undefined, note: undefined, lesson: undefined });
    clearGateFailed(r, t.id);
    out(`${t.id} todo`);
    return 0;
  }
  throw new Error('hk ticket <add|ls|show|reset>');
}
