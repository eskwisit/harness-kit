import { resolveBase, usesJj, writeTree } from '@eskwisit/harness';
import { gate, type Proof } from '@eskwisit/gate';
import { context } from '@eskwisit/harness';
import type { Profile } from '@eskwisit/harness';
import { argv, launch, model, type Host } from './host.ts';
import { message, system } from './prompt.ts';
import { citations } from './citations.ts';
import { role as getRole } from '@eskwisit/harness';
import { format, list as listNotes, select } from '@eskwisit/harness-notes';
import { list, save, type Ticket } from './store.ts';
import { land, prepare, remove, shim } from './worktree.ts';

export type RunOptions = { host: Host; parallel: number; retries: number; timeoutMin: number; cli: string; log: (line: string) => void };

const FINISHED = ['landed', 'done'];

export async function run(profile: Profile, opts: RunOptions): Promise<boolean> {
  const root = profile.root;
  const bin = shim(root, opts.cli);
  recover(profile, opts);
  for (;;) {
    const all = list(root);
    const ready = all.filter((t) => t.status === 'todo' && t.after.every((a) => FINISHED.includes(all.find((x) => x.id === a)?.status ?? '')));
    if (!ready.length) return report(all, opts.log);
    const wave = ready.slice(0, opts.parallel);
    opts.log(`wave: ${wave.map((t) => `${t.id} ${t.role}`).join(', ')}`);
    const before = writeTree(root);
    await Promise.all(wave.map((t) => work(profile, t, bin, opts)));
    if (writeTree(root) !== before) {
      opts.log('stop: the checkout changed while workers ran. Check it, then run hk run again.');
      return report(list(root), opts.log);
    }
    if (!landWave(profile, wave.map((t) => t.id), opts)) return report(list(root), opts.log);
  }
}

async function work(profile: Profile, ticket: Ticket, bin: string, opts: RunOptions) {
  const root = profile.root;
  const r = getRole(ticket.role);
  const tree = prepare(root, ticket.id);
  let t = save(root, { ...ticket, status: 'running', base: tree.base });
  const env = { ...process.env, PATH: `${bin}:${process.env['PATH'] ?? ''}`, HK_TICKET: t.id };
  const sys = system(r, t);
  const ctx = [context({ ...profile, root: tree.dir }, t.paths, r.id), ...format(select(listNotes(tree.dir), t.paths))].join('\n');
  let feedback: string | undefined;
  for (let attempt = 0; attempt <= opts.retries; attempt++) {
    const cmd = argv(opts.host, r, sys, message(t, ctx, feedback), model(opts.host, r, profile.models));
    const res = await launch(cmd, tree.dir, env, opts.timeoutMin * 60_000);
    t = { ...t, attempts: attempt + 1, report: res.text };
    if (res.code !== 0) return finish(root, { ...t, status: 'failed', note: `${opts.host} exit ${res.code}: ${res.text.split('\n')[0]}` }, opts, true);
    const blocked = /^BLOCKED:.*$/m.exec(res.text)?.[0];
    if (blocked) return finish(root, { ...t, status: 'blocked', note: blocked }, opts, true);
    const verdict = r.write.length ? writerProof(profile, tree.dir, t, r.id) : readerProof(tree.dir, t);
    t = { ...t, proof: verdict.proof };
    if (verdict.ok) return finish(root, { ...t, status: r.write.length ? 'proved' : 'done' }, opts, !r.write.length);
    feedback = verdict.out;
  }
  return finish(root, { ...t, status: 'failed', note: feedback?.split('\n')[0] }, opts, false);
}

function writerProof(profile: Profile, dir: string, t: Ticket, roleId: string): { ok: boolean; out: string; proof?: Proof } {
  if (writeTree(dir) === t.base) return { ok: false, out: 'no file changed: do the ticket, or reply BLOCKED: <reason>' };
  const proof = gate({ ...profile, root: dir }, { role: roleId, base: t.base!, ref: 'HEAD', scope: t.paths, cwd: dir });
  const failed = proof.steps.find((s) => !s.ok);
  return { ok: proof.ok, out: failed ? `${failed.name}:\n${failed.out}` : '', proof };
}

function readerProof(dir: string, t: Ticket): { ok: boolean; out: string; proof?: Proof } {
  if (writeTree(dir) !== t.base) return { ok: false, out: 'you changed files: a reader must not change files' };
  return citations(t.report ?? '', dir);
}

function finish(root: string, t: Ticket, opts: RunOptions, cleanup: boolean) {
  save(root, t);
  if (cleanup) remove(root, t.id);
  opts.log(`${t.id} ${t.role} ${t.status}${t.note ? `: ${t.note}` : ''}`);
}

function recover(profile: Profile, opts: RunOptions) {
  for (const t of list(profile.root)) {
    if (t.status === 'running') save(profile.root, { ...t, status: 'todo', attempts: 0 });
  }
  const stranded = list(profile.root).filter((t) => t.status === 'proved').map((t) => t.id);
  if (stranded.length) landWave(profile, stranded, opts);
}

const describe = (t: Ticket): string => `hk ${t.id} ${t.role}: ${t.goal.split('\n')[0]}`.slice(0, 200);

function landWave(profile: Profile, ids: string[], opts: RunOptions): boolean {
  const root = profile.root;
  const proved = list(root).filter((t) => ids.includes(t.id) && t.status === 'proved');
  const base = resolveBase(root, profile.base);
  const viaJj = usesJj(profile);
  for (const t of proved) {
    const res = land(root, t.base!, t.proof!.tree, viaJj ? describe(t) : undefined);
    save(root, { ...t, status: res.ok ? 'landed' : 'conflict', note: res.ok ? undefined : res.out.split('\n')[0] });
    if (res.ok) remove(root, t.id);
    opts.log(`${t.id} ${res.ok ? 'landed' : `conflict: ${res.out.split('\n')[0]}`}`);
  }
  if (!proved.length) return true;
  const final = gate(profile, { role: 'all', base });
  const failed = final.steps.find((s) => !s.ok);
  opts.log(final.ok ? 'merge gate: pass' : `merge gate: fail at ${failed?.name}\n${failed?.out}`);
  return final.ok;
}

function report(all: Ticket[], log: (l: string) => void): boolean {
  const open = all.filter((t) => !FINISHED.includes(t.status));
  log(`open: ${open.map((t) => `${t.id} ${t.status}`).join(', ') || 'none'}`);
  return open.every((t) => t.status === 'todo') ? open.length === 0 : false;
}
