import { execFileSync } from 'node:child_process';
import { git, gitLimits, gitRaw } from '@eskwisit/core';
import type { SessionState } from './session-state.ts';
import { mergeTrees } from './session-tree.ts';

function onBranch(root: string, branch: string): boolean {
  try {
    return git(root, ['symbolic-ref', '-q', 'HEAD']) === `refs/heads/${branch}`;
  } catch {
    return false;
  }
}

function sessionCommits(state: SessionState): string[] {
  if (!state.baseCommit) return [];
  try {
    git(state.dir, ['merge-base', '--is-ancestor', state.baseCommit, 'HEAD']);
    return git(state.dir, ['rev-list', '--reverse', '--topo-order', '--no-merges', `${state.baseCommit}..HEAD`]).split('\n').filter(Boolean);
  } catch {
    return [];
  }
}

function gitSigns(root: string): boolean {
  try {
    return git(root, ['config', '--bool', '--get', 'commit.gpgsign']) === 'true';
  } catch {
    return false;
  }
}

function copyOnto(root: string, commit: string, parent: string, tree: string, sign: boolean): string {
  const [name, email, date] = git(root, ['log', '-1', '--format=%an%x00%ae%x00%ad', '--date=raw', commit]).split('\0');
  const env = { ...process.env, GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_AUTHOR_DATE: date };
  const input = gitRaw(root, ['log', '-1', '--format=%B', commit]);
  return execFileSync('git', ['commit-tree', ...(sign ? ['-S'] : []), tree, '-p', parent, '-F', '-'], { cwd: root, env, input, encoding: 'utf8', ...gitLimits() }).trim();
}

/**
 * Replays the commits that an agent made in a git session worktree onto the tip of the recorded branch, without touching the working tree or the index of the main checkout.
 * Each copy keeps the author, the author date and the message of its commit.
 * @param root The main checkout. Its HEAD must be on the recorded branch.
 * @param state The state of the session.
 * @param head The commit that the main checkout is on.
 * @param sign Sign each copy with the key of git. Git signs them too when `commit.gpgsign` is true.
 * @returns The new tip, or null when the session has no commits to replay, the branch does not apply, or a commit conflicts with the branch. Throws when git cannot create a commit, for example when the signing fails.
 */
export function replayCommits(root: string, state: SessionState, head: string, sign = false): string | null {
  const branch = state.branch;
  if (!branch || !onBranch(root, branch)) return null;
  const commits = sessionCommits(state);
  const signed = sign || gitSigns(root);
  let tip = head;
  for (const commit of commits) {
    const own = git(root, ['rev-parse', `${commit}^{tree}`]);
    const tipTree = git(root, ['rev-parse', `${tip}^{tree}`]);
    const tree = mergeTrees(root, git(root, ['rev-parse', `${commit}^^{tree}`]), tipTree, own);
    if (!tree) return null;
    if (tree !== tipTree) tip = copyOnto(root, commit, tip, tree, signed);
  }
  return tip === head ? null : tip;
}

/**
 * Moves the recorded branch from one commit to another, only when it still points to the first.
 * @param root The main checkout.
 * @param branch The branch name.
 * @param from The commit that the branch must point to now.
 * @param to The new commit.
 * @returns False when the branch moved meanwhile.
 */
export function moveBranch(root: string, branch: string, from: string, to: string): boolean {
  try {
    git(root, ['update-ref', '-m', 'hk: land session commits', `refs/heads/${branch}`, to, from]);
    return true;
  } catch {
    return false;
  }
}
