import { jj, writeTree, type Profile } from '@eskwisit/core';
import { changeId, freeze, frozenInHistory, isEmpty, sweepFrozen, sync, tryLand } from './jj-ops.ts';
import { flattenCommits, landChain, sessionChain } from './jj-commits.ts';
import { queueMerge } from './merge.ts';
import type { Landing } from './land-git.ts';
import { conflictLine, pulledLines, shown } from './session-lines.ts';
import { writeLanded, type SessionState } from './session-state.ts';
import { changedPaths } from './session-tree.ts';

function park(profile: Profile, state: SessionState, mine: string, copy: string, run: (root: string) => void): string[] {
  const root = profile.root;
  const tree = writeTree(state.dir);
  const paths = changedPaths(root, state.base, tree);
  jj(root, ['describe', '-r', copy, '-m', 'hk session change']);
  const ticket = queueMerge(profile, { base: state.base, tree, goal: `Merge the change of an agent session into the main checkout: ${shown(paths)}`, paths, change: copy });
  run(root);
  jj(root, ['abandon', '--retain-bookmarks', mine]);
  return [conflictLine(ticket.id)];
}

/**
 * Lands the change of a jj session workspace into the main change with a squash, and starts the workspace on a new frozen copy of the main change.
 * The commits that the agent made in the workspace land as commits on the recorded branch, below the main change. Without a recorded branch, or when they conflict, they land with the other work as uncommitted changes.
 * A change that conflicts does not touch the main checkout: it goes to a merger ticket as its own conflicted jj change.
 * @param profile The profile of the main checkout.
 * @param state The state of the session.
 * @param run Starts `hk run` in the background.
 * @returns The lines for the agent and the new base.
 */
export function landJj(profile: Profile, state: SessionState, run: (root: string) => void): Landing {
  const root = profile.root;
  const dir = state.dir;
  sync(dir);
  const chain = state.branch ? sessionChain(dir) : [];
  const theirs = writeTree(root);
  const commits = chain.length > 0 && landChain(profile, chain, state.branch!);
  if (commits) sync(dir);
  else flattenCommits(dir);
  const empty = isEmpty(dir);
  if (empty && !commits && theirs === state.base) return { lines: [] };
  const mine = changeId(dir);
  const attempt = empty ? null : tryLand(root, mine);
  let lines: string[] = [];
  if (attempt?.ok) jj(root, ['squash', '--from', mine, '--into', '@', '-u']);
  else if (attempt) lines = park(profile, state, mine, attempt.change, run);
  if (attempt?.ok || commits) writeLanded(root, writeTree(root));
  sync(dir);
  jj(dir, ['new', freeze(root)]);
  sweepFrozen(root);
  if (frozenInHistory(root)) throw new Error('hk: a frozen base copy is in the history of the main checkout');
  return { lines: [...lines, ...pulledLines(changedPaths(root, state.base, theirs))], base: writeTree(root) };
}
