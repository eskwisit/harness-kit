import { writeTree, type Proof } from '@eskwisit/core';
import { citations } from './citations.ts';
import { isConflicted } from './jj-ops.ts';
import { hasMarkers } from './merge.ts';
import { proveWithGate } from './prove-with-gate.ts';
import type { Ticket } from './store.ts';

type Verdict = { ok: boolean; out: string; proof?: Proof };

/**
 * Proves the change of a writer ticket: a file changed, no conflict marker remains in the conflicted files of a merger ticket and, under jj, the jj change has no conflict, and the gate passes.
 * @param bin - The directory of the hk shim.
 * @param dir - The worktree of the ticket.
 * @param t - The ticket.
 * @param env - The environment of the gate.
 * @param conflicted - The files that the merge left in conflict, for a merger ticket.
 * @returns The verdict, with the proof when the gate ran.
 */
export async function writerProof(bin: string, dir: string, t: Ticket, env: NodeJS.ProcessEnv, conflicted: string[]): Promise<Verdict> {
  const tree = writeTree(dir);
  if (tree === t.base) return { ok: false, out: 'no file changed: do the ticket, or reply BLOCKED: <reason>' };
  if (t.merge?.change && isConflicted(dir)) return { ok: false, out: 'the change still has a jj conflict: resolve the conflict markers in the conflicted files and keep both sides' };
  if (t.merge && t.base && hasMarkers(dir, t.base, tree, conflicted)) return { ok: false, out: 'conflict markers (<<<<<<< or >>>>>>>) remain in changed files: resolve each one and keep both sides' };
  const proof = await proveWithGate(bin, dir, ['--ticket', t.id, '--fast'], env);
  const failed = proof.steps.find((s) => !s.ok);
  return { ok: proof.ok, out: failed ? `${failed.name}:\n${failed.out}` : '', proof };
}

/**
 * Proves the report of a reader ticket: no file changed and each citation is true.
 * @param dir - The worktree of the ticket.
 * @param t - The ticket.
 * @returns The verdict, with the proof of the citations.
 */
export function readerProof(dir: string, t: Ticket): Verdict {
  if (writeTree(dir) !== t.base) return { ok: false, out: 'you changed files: a reader must not change files' };
  return citations(t.report ?? '', dir);
}
