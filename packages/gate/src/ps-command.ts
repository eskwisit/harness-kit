import { parseArgs } from 'node:util';
import type { Command } from '@eskwisit/core';
import { killProc, listProcs } from './proc-registry.ts';

/**
 * Formats the age of a process.
 * @param ms - The age in milliseconds.
 * @returns The age, such as `45s` or `3m`.
 */
export function age(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 3600)}h`;
}

/** The `hk ps` command. */
export const psCommand: Command = async (args, ctx) => {
  const { values } = parseArgs({ args, options: { json: { type: 'boolean' }, kill: { type: 'string' } } });
  const root = ctx.root();
  if (values.kill !== undefined) {
    const pid = Number(values.kill);
    if (!Number.isInteger(pid) || !killProc(root, pid)) return ctx.fail(`pid ${values.kill} is not an hk process of this repo`);
    ctx.out(`killed ${pid}`);
    return 0;
  }
  const procs = listProcs(root);
  if (values.json) ctx.out(JSON.stringify(procs));
  else if (!procs.length) ctx.out('no hk processes');
  else for (const p of procs) ctx.out(`${p.pid} ${p.role} ${age(Date.now() - (Date.parse(p.started) || Number(p.started)))} ${p.cmd} ${p.root}`);
  return 0;
};
