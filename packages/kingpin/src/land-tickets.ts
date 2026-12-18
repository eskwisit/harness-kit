import { git, loadPlugins, type Profile } from '@eskwisit/core';
import { followUp } from './follow-up.ts';
import { logWorker } from './log-worker.ts';
import { handOver, resolveChain } from './merge.ts';
import { failedFiles, list, save, type Ticket } from './store.ts';
import { backendFor } from './tree-backend.ts';
import { treeDir } from './worktree.ts';
import type { RunOptions } from './run.ts';

/**
 * Adds the follow-up ticket of a finished ticket, when a review step follows.
 * @param profile - The repo profile.
 * @param t - The ticket that finished.
 * @param opts - The run options.
 */
export function next(profile: Profile, t: Ticket, opts: RunOptions) {
  const n = followUp(profile, t);
  if (n) opts.log(`${n.id} ${n.role} added: ${n.goal.split('\n')[0]}`);
}

const describe = (t: Ticket): string => `hk ${t.id} ${t.role}: ${t.goal.split('\n')[0]}`.slice(0, 200);

/**
 * Lands the proved tickets among the ids, one change each. A ticket that conflicts goes to a merger ticket.
 * @param profile - The repo profile.
 * @param ids - The ticket ids to land.
 * @param opts - The run options.
 * @returns The ids of the landed tickets.
 */
export async function landTickets(profile: Profile, ids: string[], opts: RunOptions): Promise<string[]> {
  const root = profile.root;
  const proved = list(root).filter((t) => ids.includes(t.id) && t.status === 'proved');
  const backend = backendFor(profile);
  const landed: string[] = [];
  for (const t of proved) {
    const res = backend.landTicket(root, t, describe(t), profile.commit.sign);
    if (!res.ok) {
      handOver(profile, t, res.out, opts.log, res.change);
      continue;
    }
    const done = save(root, { ...t, status: 'landed', note: undefined });
    logWorker(root, 'end', done, { note: done.note });
    next(profile, done, opts);
    await learn(profile, t, opts);
    if (profile.worktrees.cleanup) backend.remove(root, treeDir(root, t.id));
    landed.push(t.id);
    opts.log(`${[t.id, ...resolveChain(root, done)].join(', ')} landed`);
  }
  return landed;
}

/**
 * Gives the lesson of a landed ticket to the plugins.
 * @param profile - The repo profile.
 * @param t - The landed ticket.
 * @param opts - The run options.
 */
export async function learn(profile: Profile, t: Ticket, opts: RunOptions) {
  if (!t.lesson || !t.base || !t.proof) return;
  const changed = git(profile.root, ['diff', '--name-only', t.base, t.proof.tree]).split('\n').filter(Boolean);
  const flagged = failedFiles(profile.root, t.id).filter((p) => changed.includes(p));
  const paths = flagged.length ? flagged : changed;
  for (const p of await loadPlugins(profile.root, profile.plugins)) p.learn?.(profile.root, { paths, text: t.lesson });
  opts.log(`${t.id} learned: ${t.lesson}`);
}
