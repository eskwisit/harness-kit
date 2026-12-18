import { existsSync } from 'node:fs';
import { approvedPaths } from './approvals.ts';
import { runChecks, type Finding } from './checks/index.ts';
import { match } from './checks/scope.ts';
import { fillScope } from './fill-scope.ts';
import { runGroup } from './proc-group.ts';
import { missingModules, missingTool } from './missing-tools.ts';
import { generated, outdated, snapshot, sync, type Check, type Profile, type Proof, type Step } from '@eskwisit/core';
import { role as getRole } from '@eskwisit/core';

export type { Proof, Step } from '@eskwisit/core';
export type GateOptions = { role: string; base: string; ref?: string; scope?: string[]; files?: string[]; commands?: boolean; cwd?: string; timeoutMin?: number; checks?: Record<string, Check>; allow?: string[]; progress?: (line: string) => void; heartbeatMs?: number; fast?: boolean };

export const FAST_KEYS = ['format', 'style', 'lint'];

/**
 * Tells if a gate run is fast: the option is set and the role is not `all`.
 * @param opts - The gate options.
 * @returns True when test and build are skipped.
 */
export const isFast = (opts: GateOptions): boolean => Boolean(opts.fast) && opts.role !== 'all';

const fastMark = (opts: GateOptions): { fast?: true } => (isFast(opts) ? { fast: true } : {});

type Snap = ReturnType<typeof snapshot>;

const only = (s: Snap, files?: string[]): Snap =>
  files ? { ...s, changes: s.changes.filter((c) => files.includes(c.path)), added: new Map([...s.added].filter(([p]) => files.includes(p))) } : s;

/** Run only the hk checks synchronously, returning a proof with the checks step. */
export function checkGate(profile: Profile, opts: GateOptions): Proof {
  return checked(profile, opts).proof;
}

function checked(profile: Profile, opts: GateOptions): { proof: Proof; changed: string[] } {
  const r = opts.role === 'all' ? null : getRole(opts.role, profile);
  const say = opts.progress ?? (() => {});
  const root = opts.cwd ?? profile.root;
  if (!existsSync(root)) return { changed: [], proof: { role: opts.role, base: opts.base, tree: '', ok: false, steps: [{ name: 'cwd', ok: false, ms: 0, out: `working directory ${root} does not exist` }], at: new Date().toISOString(), ...fastMark(opts) } };
  const accepted = (made: string[]) => [...(r?.allow ?? []), ...(opts.allow ?? []), ...made, ...approvedPaths(root)];
  const first = snapshot(root, opts.base, opts.files);
  const stale = staleHarness(profile, first, opts.base, accepted(generated(profile, opts.base, first.changes.map((c) => c.path))));
  if (stale.length) {
    sync(profile, false);
    say(`gate ${opts.role}: hk sync updated ${stale.length} harness files that an earlier hk version wrote`);
  }
  const full = stale.length ? snapshot(root, opts.base, opts.files) : first;
  const snap = only(full, opts.files);
  const allow = accepted(generated(profile, opts.base, full.changes.map((c) => c.path)));
  const step = checkStep(profile, snap, opts, allow.length ? allow : undefined);
  say(stepLine(opts.role, step));
  return { changed: snap.changes.map((c) => c.path), proof: { role: opts.role, base: opts.base, tree: snap.tree, ok: step.ok, steps: [step], at: new Date().toISOString(), ...fastMark(opts) } };
}

/** Run checks and role commands, returning the proof. */
export async function gate(profile: Profile, opts: GateOptions): Promise<Proof> {
  const { proof, changed } = checked(profile, opts);
  if (!proof.ok || opts.commands === false) return proof;
  const say = opts.progress ?? (() => {});
  if (opts.role !== 'all' && !changed.length) {
    say(`gate ${opts.role}: no changed files, lint/test/build skipped`);
    return proof;
  }
  const steps = [...proof.steps];
  const all = opts.role === 'all' ? ['format', 'style', 'lint', 'test', 'build'] : getRole(opts.role, profile).commands;
  const keys = isFast(opts) ? all.filter((k) => FAST_KEYS.includes(k)) : all;
  if (isFast(opts)) say(`gate ${opts.role}: fast, test/build skipped`);
  const cwd = opts.cwd ?? profile.root;
  const filled = keys.flatMap((key) => (profile.commands[key] ? [{ key, ...fillScope(profile.commands[key]!, opts.role, opts.ref ?? opts.base, changed) }] : []));
  const todo = filled.map(({ key, run }) => ({ key, run }));
  const dropped = [...new Set(filled.flatMap((f) => f.dropped))];
  if (dropped.length) say(`gate ${opts.role}: ${dropped.length} files with a comma in the name are not in the scope: ${dropped.join(', ')}`);
  const noModules = missingModules(cwd, todo.map((t) => t.run));
  if (noModules) steps.push({ name: 'install', ok: false, ms: 0, out: noModules });
  for (const { key, run } of noModules ? [] : todo) {
    if (!steps.every((s) => s.ok)) break;
    say(`gate ${opts.role}: ${key} started at ${new Date().toTimeString().slice(0, 8)}: ${run}`);
    steps.push(await command(cwd, key, run, opts, say));
    say(stepLine(opts.role, steps.at(-1)!));
  }
  if (noModules) say(stepLine(opts.role, steps.at(-1)!));
  return { ...proof, ok: steps.every((s) => s.ok), steps, at: new Date().toISOString() };
}

const stepLine = (role: string, s: Step) => `gate ${role}: ${s.name} ${s.ok ? 'pass' : 'fail'} in ${Math.round(s.ms / 1000)}s`;

function staleHarness(profile: Profile, full: Snap, rev: string, allow: string[]): string[] {
  const changed = full.changes.map((c) => c.path).filter((rel) => match(rel, profile.protected) && !match(rel, allow));
  return changed.length ? outdated(profile, rev, changed) : [];
}
function checkStep(profile: Profile, snap: ReturnType<typeof snapshot>, opts: GateOptions, allow?: string[]): Step {
  const start = Date.now();
  const scopes = [opts.scope ?? [], opts.role === 'all' ? [] : getRole(opts.role, profile).write].filter((g) => g.length);
  const findings = runChecks(profile, snap, { role: opts.role, scopes, allow, deny: opts.role === 'all' ? undefined : getRole(opts.role, profile).deny, extra: opts.checks });
  return { name: 'checks', ok: findings.length === 0, ms: Date.now() - start, out: format(findings) };
}

export function format(findings: Finding[]): string {
  return findings.map((f) => `${f.file}${f.line ? `:${f.line}` : ''} ${f.check}: ${f.message}`).join('\n');
}

async function command(cwd: string, name: string, cmd: string, opts: GateOptions, say: (line: string) => void): Promise<Step> {
  const start = Date.now();
  const problem = existsSync(cwd) ? missingTool(cwd, cmd) : `working directory ${cwd} does not exist`;
  if (problem) return { name, cmd, ok: false, ms: 0, out: problem };
  const timeoutMin = opts.timeoutMin ?? 10;
  const onBeat = (ms: number) => say(`gate ${opts.role}: ${name} still running after ${Math.round(ms / 1000)}s`);
  const res = await runGroup(cmd, { cwd, timeoutMs: timeoutMin * 60_000, heartbeatMs: opts.heartbeatMs ?? 30_000, onBeat, root: cwd, role: opts.role });
  const ok = res.status === 0 && !res.timedOut;
  const out = ok ? '' : (res.timedOut ? `timeout after ${timeoutMin} min\n` : '') + tail(res.out, 40);
  return { name, cmd, ok, ms: Date.now() - start, out };
}

function tail(text: string, n: number): string {
  return text.trim().split('\n').slice(-n).join('\n');
}
