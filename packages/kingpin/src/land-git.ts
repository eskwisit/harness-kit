import { git, writeTree, type Profile } from '@eskwisit/core';
import { moveBranch, replayCommits } from './land-commits.ts';
import { queueMerge } from './merge.ts';
import { conflictLine, pulledLines, shown } from './session-lines.ts';
import { writeLanded, type SessionState } from './session-state.ts';
import { applyDiff, changedPaths, mergeTrees, resync } from './session-tree.ts';

/** The lines for the agent and the new base tree of the session, and for a git session the new base commit. No base means the session state stays as it was. */
export type Landing = { lines: string[]; base?: string; baseCommit?: string };

function conflict(profile: Profile, base: string, tree: string, run: (root: string) => void): string[] {
  const paths = changedPaths(profile.root, base, tree);
  const ticket = queueMerge(profile, { base, tree, goal: `Merge the change of an agent session into the main checkout: ${shown(paths)}`, paths });
  run(profile.root);
  return [conflictLine(ticket.id)];
}

function replay(root: string, state: SessionState, head: string, sign: boolean, lines: string[]): string | null {
  try {
    return replayCommits(root, state, head, sign);
  } catch (e) {
    const why = String(e instanceof Error ? e.message : e).split('\n').find((l) => l.trim()) ?? 'git failed';
    lines.push(`The session commits did not land as commits (${why.trim()}). The branch stays as it was and the changes landed as uncommitted changes. Fix the signing of git (user.signingkey, gpg.program), then commit them with hk commit.`);
    return null;
  }
}

function integrate(root: string, state: SessionState, mine: string, theirs: string, head: string, sign: boolean, lines: string[]): boolean {
  const merged = mine === state.base ? theirs : theirs === state.base ? mine : mergeTrees(root, state.base, theirs, mine);
  if (merged === null) return false;
  const tip = replay(root, state, head, sign, lines);
  const moved = tip !== null && moveBranch(root, state.branch!, head, tip);
  if (!applyDiff(root, theirs, merged)) {
    if (moved) moveBranch(root, state.branch!, tip, head);
    return false;
  }
  if (moved) git(root, ['reset', '-q']);
  if (merged !== theirs) writeLanded(root, writeTree(root));
  return true;
}

/**
 * Lands the change of a git session worktree with a three-way merge of trees, and pulls the other changes into the worktree.
 * The commits that the agent made in the worktree land as commits on the recorded branch, with their authors and messages, when the main checkout is on that branch.
 * The uncommitted work lands as uncommitted changes. Without a recorded branch, the commits land as uncommitted changes.
 * @param profile The profile of the main checkout.
 * @param state The state of the session.
 * @param run Starts `hk run` in the background.
 * @returns The lines for the agent and the new base.
 */
export function landGit(profile: Profile, state: SessionState, run: (root: string) => void): Landing {
  const root = profile.root;
  const mine = writeTree(state.dir);
  const theirs = writeTree(root);
  const head = git(root, ['rev-parse', 'HEAD']);
  if (mine === state.base && theirs === state.base && git(state.dir, ['rev-parse', 'HEAD']) === head) return { lines: [] };
  const notes: string[] = [];
  const landed = integrate(root, state, mine, theirs, head, profile.commit.sign !== false, notes);
  const lines = [...notes, ...(mine === state.base || landed ? [] : conflict(profile, state.base, mine, run))];
  const pulled = changedPaths(root, state.base, theirs);
  const base = resync(root, state.dir, mine);
  return { lines: [...lines, ...pulledLines(pulled)], base: base ?? state.base, ...(base ? { baseCommit: git(state.dir, ['rev-parse', 'HEAD']) } : {}) };
}
