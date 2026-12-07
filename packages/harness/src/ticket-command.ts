import { parseArgs } from 'node:util';
import { git } from './git.ts';
import { load } from './profile.ts';
import { plan } from './superagent/plan.ts';
import { run } from './superagent/run.ts';
import { role as getRole } from './superagent/roles.ts';
import { add, get, list, save } from './superagent/store.ts';
import type { Host } from './superagent/host.ts';

const out = (line: string) => process.stdout.write(`${line}\n`);
const root = () => git(process.cwd(), ['rev-parse', '--show-toplevel']);
const csv = (v?: string) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);
function int(name: string, value: string | undefined, fallback: number, min: number): number {
  const n = value === undefined ? fallback : Number(value);
  if (!Number.isInteger(n) || n < min) throw new Error(`--${name} must be an integer >= ${min}`);
  return n;
}

const hostOf = (v?: string): Host => (v === 'pi' || process.env['HK_HOST'] === 'pi' ? 'pi' : 'claude');

export function ticketCommand(cli: string): Record<string, (args: string[]) => Promise<number> | number> {
  return {
    ticket: (args) => ticket(args),
    plan: async (args) => {
      const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { host: { type: 'string' } } });
      const made = await plan(load(root()), positionals.join(' '), hostOf(values.host));
      for (const t of made) out(`${t.id} ${t.role} [${t.paths.join(', ')}]${t.after.length ? ` after ${t.after.join(',')}` : ''}: ${t.goal}`);
      return 0;
    },
    run: async (args) => {
      const { values } = parseArgs({
        args,
        options: { host: { type: 'string' }, parallel: { type: 'string' }, retries: { type: 'string' }, timeout: { type: 'string' } },
      });
      const ok = await run(load(root()), {
        host: hostOf(values.host),
        parallel: int('parallel', values.parallel, 4, 1),
        retries: int('retries', values.retries, 1, 0),
        timeoutMin: int('timeout', values.timeout, 30, 1),
        cli,
        log: out,
      });
      return ok ? 0 : 1;
    },
  };
}

function ticket(args: string[]): number {
  const [sub, ...rest] = args;
  const r = root();
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: { role: { type: 'string' }, goal: { type: 'string' }, paths: { type: 'string' }, after: { type: 'string' } },
  });
  if (sub === 'add') {
    if (!values.role || !values.goal) throw new Error('give --role and --goal');
    const t = add(r, { role: values.role, goal: values.goal, paths: csv(values.paths), after: csv(values.after) }, getRole(values.role).write.length > 0);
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
    save(r, { ...t, status: 'todo', attempts: 0, proof: undefined, report: undefined, note: undefined });
    out(`${t.id} todo`);
    return 0;
  }
  throw new Error('hk ticket <add|ls|show|reset>');
}
