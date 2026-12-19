import { attachHead, git, jj, nearestBranch, usesJj, type Profile } from '@eskwisit/core';
import type { SessionState } from './session-state.ts';

function gitBranch(root: string): string {
  try {
    return git(root, ['symbolic-ref', '--short', '-q', 'HEAD']).trim();
  } catch {
    return '';
  }
}

/**
 * Finds the branch that the main checkout is on. Under jj with a detached HEAD, it is the one nearest local bookmark.
 * @param profile The profile of the main checkout.
 * @returns The branch name, or undefined when there is none.
 */
export function currentBranch(profile: Profile): string | undefined {
  const name = gitBranch(profile.root);
  if (name) return name;
  return (usesJj(profile) ? nearestBranch(profile.root) : null) ?? undefined;
}

function attachJj(root: string, branch: string): string[] {
  try {
    if (!jj(root, ['log', '-r', `${branch} & ::@-`, '--no-graph', '-T', 'change_id'])) return [`The main checkout is not on top of branch ${branch}, so hk left it as it is. Do not tell the user to merge.`];
    return attachHead(root, branch) ? [] : [`hk could not put the main checkout on branch ${branch}. Do not tell the user to merge.`];
  } catch {
    return [`hk could not put the main checkout on branch ${branch}. Do not tell the user to merge.`];
  }
}

function switchGit(root: string, branch: string): string[] {
  try {
    git(root, ['switch', '-q', branch]);
    return [];
  } catch {
    return [`hk could not switch the main checkout to branch ${branch}: the landed change conflicts with it. hk keeps the change in the main checkout. Do not tell the user to merge.`];
  }
}

/**
 * Puts the main checkout back on the branch that the session started from, after a landing.
 * @param profile The profile of the main checkout.
 * @param state The state of the session. A state without a branch changes nothing.
 * @param backend The backend that made the session folder.
 * @returns The lines for the agent, empty when the checkout is on the branch.
 */
export function returnToBranch(profile: Profile, state: SessionState, backend: 'git' | 'jj'): string[] {
  const branch = state.branch;
  if (!branch) {
    if (backend === 'jj' && !gitBranch(profile.root)) attachHead(profile.root);
    return [];
  }
  if (backend === 'jj') return attachJj(profile.root, branch);
  return gitBranch(profile.root) === branch ? [] : switchGit(profile.root, branch);
}

/**
 * Puts a detached git HEAD of the main checkout back on the branch of the session, when jj made the session folder. An attached HEAD stays as it is.
 * @param profile The profile of the main checkout.
 * @param state The state of the session.
 * @param backend The backend that made the session folder.
 * @returns The lines for the agent, empty when the checkout is on a branch.
 */
export function reattach(profile: Profile, state: SessionState, backend: 'git' | 'jj'): string[] {
  return backend === 'jj' && !gitBranch(profile.root) ? returnToBranch(profile, state, 'jj') : [];
}
