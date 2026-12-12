import { attachHead, context, effortFor, git, loadPlugins, resolveBase, usesJj, writeTree, type Profile, type Proof } from '@eskwisit/core';
import { argv, type Host } from './host.ts';
import { launchWithFallback } from './fallback.ts';
import { candidates, cliModel } from './models.ts';
import { lessonOf, message, system } from './prompt.ts';
import { citations } from './citations.ts';
import { role as getRole } from '@eskwisit/core';
import { proveWithGate } from './prove-with-gate.ts';
import { failedFiles, gateFailed, list, save, type Ticket } from './store.ts';
import { inCheckout, nextStart } from './in-checkout.ts';
import { pool } from './pool.ts';
import { land, prepare, remove, removeAll, shim } from './worktree.ts';
import { logWorker } from './log-worker.ts';
import { followUp } from './follow-up.ts';
import { watchCancel } from './watch-cancel.ts';
import { acquireRunLock } from './run-lock.ts';
import { relative } from 'node:path';

export type RunOptions = { host: Host; parallel: number; retries: number; timeoutMin: number; cli: string; log: (line: string) => void };

const FINISHED = ['landed', 'done'];
const PARKED = ['draft', 'cancelled'];
const CANCELLED = 'cancelled by hk ticket cancel';

export async function run(profile: Profile, opts: RunOptions): Promise<boolean> {
  const release = await acquireRunLock(profile.root, { log: opts.log });
  try {
    return await locked(profile, opts);
  } finally {
    release();
  }
}

async function locked(profile: Profile, opts: RunOptions): Promise<boolean> {
  const root = profile.root;
  const exclude = profile.worktrees.exclude;
  const bin = shim(root, opts.cli);
  await recover(profile, bin, opts);
  let expected = writeTree(root);
  const pick = (running: Ticket[]) => {
    const all = list(root);
    const ready = all.filter((t) => t.status === 'todo' && !running.some((r) => r.id === t.id) && t.after.every((a) => FINISHED.includes(all.find((x) => x.id === a)?.status ?? '')));
    const start = nextStart(ready, running, exclude, opts.parallel);
    if (start.length) opts.log(`start${inCheckout(start[0]!, exclude) ? ' (main checkout)' : ''}: ${start.map((t) => `${t.id} ${t.role}`).join(', ')}`);
    return start;
  };
  const settle = async (t: Ticket) => {
    if (!inCheckout(t, exclude) && writeTree(root) !== expected) {
      opts.log('stop: the checkout changed while workers ran. Check it, then run hk run again.');
      return false;
    }
    const ok = await landWave(profile, list(root).filter((x) => x.status === 'proved').map((x) => x.id), bin, opts);
    expected = writeTree(root);
    return ok;
  };
  await pool({ pick, work: (t) => work(profile, t, bin, opts), settle });
  return done(profile, list(root), opts.log);
}

async function work(profile: Profile, ticket: Ticket, bin: string, opts: RunOptions) {
  const cancel = watchCancel(profile.root, ticket.id);
  try {
    return await attempts(profile, ticket, bin, opts, cancel.signal);
  } finally {
    cancel.stop();
  }
}

async function attempts(profile: Profile, ticket: Ticket, bin: string, opts: RunOptions, signal: AbortSignal) {
  const root = profile.root;
  const r = getRole(ticket.role, profile);
  const local = inCheckout(ticket, profile.worktrees.exclude);
  const tree = local ? { dir: root, base: writeTree(root) } : prepare(root, ticket.id);
  let t = save(root, { ...ticket, status: 'running', base: tree.base });
  const env = { ...process.env, PATH: `${bin}:${process.env['PATH'] ?? ''}`, HK_TICKET: t.id };
  const sys = system(r, t);
  const notes = (await loadPlugins(root, profile.plugins)).flatMap((p) => p.context?.(tree.dir, t.paths) ?? []);
  const ctx = [context({ ...profile, root: tree.dir }, t.paths, r.id), ...notes].join('\n');
  let feedback: string | undefined;
  let models = candidates(opts.host, r, profile.models);
  opts.log(logWorker(root, 'start', t, { model: models[0] ?? 'default', where: local ? 'main checkout' : relative(root, tree.dir), attempt: 1 }));
  const switched = (failed: string, next: string, reason: string) => opts.log(logWorker(root, 'update', t, { model: next, note: `${failed} failed, fallback to ${next}: ${reason}` }));
  for (let attempt = 0; attempt <= opts.retries; attempt++) {
    const command = (m: string | undefined) => argv(opts.host, r, sys, message(t, ctx, feedback), m && cliModel(opts.host, m), effortFor(r, profile, attempt));
    const res = await launchWithFallback(models, command, tree.dir, env, opts.timeoutMin * 60_000, switched, signal);
    if (res.model) models = [res.model, ...models.filter((m) => m !== res.model)];
    t = { ...t, attempts: attempt + 1, report: res.text, costUsd: (t.costUsd ?? 0) + (res.cost ?? 0) };
    if (signal.aborted) return finish(profile, { ...t, status: 'cancelled', note: CANCELLED }, opts, false);
    if (res.code !== 0) return finish(profile, { ...t, status: 'failed', note: `${opts.host} exit ${res.code}: ${res.text.split('\n')[0]}` }, opts, !local);
    const blocked = /^BLOCKED:.*$/m.exec(res.text)?.[0];
    if (blocked) return finish(profile, { ...t, status: 'blocked', note: blocked }, opts, !local);
    const verdict = r.write.length ? await writerProof(bin, tree.dir, t, env) : readerProof(tree.dir, t);
    t = { ...t, proof: verdict.proof };
    if (signal.aborted) return finish(profile, { ...t, status: 'cancelled', note: CANCELLED }, opts, false);
    const lesson = lessonOf(res.text, attempt > 0 || gateFailed(root, t.id));
    if (verdict.ok) return accept(profile, { ...t, ...(lesson ? { lesson } : {}) }, r.write.length > 0, local, opts);
    feedback = verdict.out;
    if (attempt < opts.retries) opts.log(logWorker(root, 'update', t, { attempt: attempt + 2, note: feedback.split('\n')[0] }));
  }
  return finish(profile, { ...t, status: 'failed', note: feedback?.split('\n')[0] }, opts, false);
}

async function writerProof(bin: string, dir: string, t: Ticket, env: NodeJS.ProcessEnv): Promise<{ ok: boolean; out: string; proof?: Proof }> {
  if (writeTree(dir) === t.base) return { ok: false, out: 'no file changed: do the ticket, or reply BLOCKED: <reason>' };
  const proof = await proveWithGate(bin, dir, ['--ticket', t.id], env);
  const failed = proof.steps.find((s) => !s.ok);
  return { ok: proof.ok, out: failed ? `${failed.name}:\n${failed.out}` : '', proof };
}

function readerProof(dir: string, t: Ticket): { ok: boolean; out: string; proof?: Proof } {
  if (writeTree(dir) !== t.base) return { ok: false, out: 'you changed files: a reader must not change files' };
  return citations(t.report ?? '', dir);
}

async function accept(profile: Profile, t: Ticket, writes: boolean, local: boolean, opts: RunOptions) {
  if (writes && local) {
    const landed: Ticket = { ...t, status: 'landed' };
    finish(profile, landed, opts, false);
    next(profile, landed, opts);
    return learn(profile, landed, opts);
  }
  const ok: Ticket = { ...t, status: writes ? 'proved' : 'done' };
  finish(profile, ok, opts, !writes && !local);
  return next(profile, ok, opts);
}

function next(profile: Profile, t: Ticket, opts: RunOptions) {
  const n = followUp(profile, t);
  if (n) opts.log(`${n.id} ${n.role} added: ${n.goal.split('\n')[0]}`);
}

function finish(profile: Profile, t: Ticket, opts: RunOptions, cleanup: boolean) {
  const root = profile.root;
  save(root, t);
  if (cleanup && profile.worktrees.cleanup) remove(root, t.id);
  logWorker(root, t.status === 'proved' ? 'update' : 'end', t, { note: t.note, costUsd: t.costUsd });
  opts.log(`${t.id} ${t.role} ${t.status}${t.costUsd ? ` $${t.costUsd.toFixed(3)}` : ''}${t.note ? `: ${t.note}` : ''}`);
}

async function recover(profile: Profile, bin: string, opts: RunOptions) {
  for (const t of list(profile.root)) {
    if (t.status === 'running') save(profile.root, { ...t, status: 'todo', attempts: 0 });
  }
  const stranded = list(profile.root).filter((t) => t.status === 'proved').map((t) => t.id);
  if (stranded.length) await landWave(profile, stranded, bin, opts);
}

const describe = (t: Ticket): string => `hk ${t.id} ${t.role}: ${t.goal.split('\n')[0]}`.slice(0, 200);

async function landWave(profile: Profile, ids: string[], bin: string, opts: RunOptions): Promise<boolean> {
  const root = profile.root;
  const proved = list(root).filter((t) => ids.includes(t.id) && t.status === 'proved');
  const base = resolveBase(root, profile.base);
  const viaJj = usesJj(profile);
  for (const t of proved) {
    const res = land(root, t.base!, t.proof!.tree, viaJj ? describe(t) : undefined, profile.commit.sign);
    const done = save(root, { ...t, status: res.ok ? 'landed' : 'conflict', note: res.ok ? undefined : res.out.split('\n')[0] });
    logWorker(root, 'end', done, { note: done.note });
    if (res.ok) next(profile, done, opts);
    if (res.ok) await learn(profile, t, opts);
    if (res.ok && profile.worktrees.cleanup) remove(root, t.id);
    opts.log(`${t.id} ${res.ok ? 'landed' : `conflict: ${res.out.split('\n')[0]}`}`);
  }
  if (!proved.length) return true;
  const final = await proveWithGate(bin, root, ['all', '--base', base]);
  const failed = final.steps.find((s) => !s.ok);
  opts.log(final.ok ? 'merge gate: pass' : `merge gate: fail at ${failed?.name}\n${failed?.out}`);
  return final.ok;
}

async function learn(profile: Profile, t: Ticket, opts: RunOptions) {
  if (!t.lesson || !t.base || !t.proof) return;
  const changed = git(profile.root, ['diff', '--name-only', t.base, t.proof.tree]).split('\n').filter(Boolean);
  const flagged = failedFiles(profile.root, t.id).filter((p) => changed.includes(p));
  const paths = flagged.length ? flagged : changed;
  for (const p of await loadPlugins(profile.root, profile.plugins)) p.learn?.(profile.root, { paths, text: t.lesson });
  opts.log(`${t.id} learned: ${t.lesson}`);
}

function done(profile: Profile, all: Ticket[], log: (l: string) => void): boolean {
  if (profile.worktrees.cleanup) removeAll(profile.root);
  if (usesJj(profile)) attachHead(profile.root);
  return report(all, log);
}

function report(all: Ticket[], log: (l: string) => void): boolean {
  const open = all.filter((t) => !FINISHED.includes(t.status) && !PARKED.includes(t.status));
  const parked = all.filter((t) => PARKED.includes(t.status));
  log(`open: ${open.map((t) => `${t.id} ${t.status}`).join(', ') || 'none'}`);
  if (parked.length) log(`parked: ${parked.map((t) => `${t.id} ${t.status}`).join(', ')}. A draft starts after hk ticket ok. A cancelled ticket starts after hk ticket reset.`);
  return open.length === 0;
}
