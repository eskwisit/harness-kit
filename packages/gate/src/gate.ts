import { spawnSync } from 'node:child_process';
import { runChecks, type Finding } from './checks/index.ts';
import { snapshot } from '@eskwisit/harness';
import type { Profile } from '@eskwisit/harness';
import { role as getRole } from '@eskwisit/harness';

export type Step = { name: string; cmd?: string; ok: boolean; ms: number; out: string };
export type Proof = { role: string; base: string; tree: string; ok: boolean; steps: Step[]; at: string };
export type GateOptions = { role: string; base: string; ref?: string; scope?: string[]; commands?: boolean; cwd?: string; timeoutMin?: number };

export function gate(profile: Profile, opts: GateOptions): Proof {
  const r = opts.role === 'all' ? null : getRole(opts.role);
  const snap = snapshot(opts.cwd ?? profile.root, opts.base);
  const steps: Step[] = [checkStep(profile, snap, opts, r?.allow)];
  const keys = r ? r.commands : ['lint', 'test', 'build'];
  for (const key of opts.commands === false ? [] : keys) {
    if (!steps.every((s) => s.ok)) break;
    const cmd = profile.commands[key];
    if (cmd) steps.push(command(opts.cwd ?? profile.root, key, cmd.replaceAll('{base}', opts.ref ?? opts.base), opts.timeoutMin ?? 30));
  }
  return { role: opts.role, base: opts.base, tree: snap.tree, ok: steps.every((s) => s.ok), steps, at: new Date().toISOString() };
}

function checkStep(profile: Profile, snap: ReturnType<typeof snapshot>, opts: GateOptions, allow?: string[]): Step {
  const start = Date.now();
  const scopes = [opts.scope ?? [], opts.role === 'all' ? [] : getRole(opts.role).write].filter((g) => g.length);
  const findings = runChecks(profile, snap, { role: opts.role, scopes, allow });
  return { name: 'checks', ok: findings.length === 0, ms: Date.now() - start, out: format(findings) };
}

export function format(findings: Finding[]): string {
  return findings.map((f) => `${f.file}${f.line ? `:${f.line}` : ''} ${f.check}: ${f.message}`).join('\n');
}

function command(cwd: string, name: string, cmd: string, timeoutMin: number): Step {
  const start = Date.now();
  const res = spawnSync(cmd, { cwd, shell: true, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: timeoutMin * 60_000 });
  const ok = res.status === 0;
  const timedOut = res.error && /ETIMEDOUT/.test(String(res.error)) ? `timeout after ${timeoutMin} min\n` : '';
  const out = ok ? '' : timedOut + tail(`${res.stdout ?? ''}\n${res.stderr ?? ''}`, 40);
  return { name, cmd, ok, ms: Date.now() - start, out };
}

function tail(text: string, n: number): string {
  return text.trim().split('\n').slice(-n).join('\n');
}
