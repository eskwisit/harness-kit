import { spawnSync } from 'node:child_process';
import { approvedPaths } from './approvals.ts';
import { runChecks, type Finding } from './checks/index.ts';
import { match } from './checks/scope.ts';
import { finding, generated, hkCommand, outdated, snapshot, type Check, type Profile, type Proof, type Step } from '@eskwisit/core';
import { role as getRole } from '@eskwisit/core';

export type { Proof, Step } from '@eskwisit/core';
export type GateOptions = { role: string; base: string; ref?: string; scope?: string[]; files?: string[]; commands?: boolean; cwd?: string; timeoutMin?: number; checks?: Record<string, Check>; allow?: string[]; progress?: (line: string) => void };

type Snap = ReturnType<typeof snapshot>;

const only = (s: Snap, files?: string[]): Snap =>
  files ? { ...s, changes: s.changes.filter((c) => files.includes(c.path)), added: new Map([...s.added].filter(([p]) => files.includes(p))) } : s;

export function gate(profile: Profile, opts: GateOptions): Proof {
  const r = opts.role === 'all' ? null : getRole(opts.role, profile);
  const full = snapshot(opts.cwd ?? profile.root, opts.base);
  const snap = only(full, opts.files);
  const made = generated(profile, opts.base, full.changes.map((c) => c.path));
  const base = [...(r?.allow ?? []), ...(opts.allow ?? []), ...made, ...approvedPaths(opts.cwd ?? profile.root)];
  const stale = staleHarness(profile, full, opts.base, base);
  const allow = [...base, ...stale];
  const say = opts.progress ?? (() => {});
  const checks = stale.length ? { ...opts.checks, sync: syncCheck(profile, stale) } : opts.checks;
  const steps: Step[] = [checkStep(profile, snap, { ...opts, checks }, allow.length ? allow : undefined)];
  say(stepLine(opts.role, steps[0]!));
  const keys = r ? r.commands : ['format', 'style', 'lint', 'test', 'build'];
  for (const key of opts.commands === false ? [] : keys) {
    if (!steps.every((s) => s.ok)) break;
    const cmd = profile.commands[key];
    if (!cmd) continue;
    const run = cmd.replaceAll('{base}', opts.ref ?? opts.base);
    say(`gate ${opts.role}: ${key} started at ${new Date().toTimeString().slice(0, 8)}: ${run}`);
    steps.push(command(opts.cwd ?? profile.root, key, run, opts.timeoutMin ?? 30));
    say(stepLine(opts.role, steps.at(-1)!));
  }
  return { role: opts.role, base: opts.base, tree: snap.tree, ok: steps.every((s) => s.ok), steps, at: new Date().toISOString() };
}

const stepLine = (role: string, s: Step) => `gate ${role}: ${s.name} ${s.ok ? 'pass' : 'fail'} in ${Math.round(s.ms / 1000)}s`;

function staleHarness(profile: Profile, full: Snap, rev: string, allow: string[]): string[] {
  const changed = full.changes.map((c) => c.path).filter((rel) => match(rel, profile.protected) && !match(rel, allow));
  return changed.length ? outdated(profile, rev, changed) : [];
}

const syncCheck = (profile: Profile, stale: string[]): Check => (input) =>
  input.snap.changes
    .filter((c) => stale.includes(c.path))
    .map((c) => finding('sync', c.path, `hk did not write this content with the current version of hk. Run: ${hkCommand(profile)} sync. This file needs no approval of the user.`));

function checkStep(profile: Profile, snap: ReturnType<typeof snapshot>, opts: GateOptions, allow?: string[]): Step {
  const start = Date.now();
  const scopes = [opts.scope ?? [], opts.role === 'all' ? [] : getRole(opts.role, profile).write].filter((g) => g.length);
  const findings = runChecks(profile, snap, { role: opts.role, scopes, allow, deny: opts.role === 'all' ? undefined : getRole(opts.role, profile).deny, extra: opts.checks });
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
