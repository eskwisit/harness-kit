import { git, type Profile } from '@eskwisit/core';
import type { SessionState } from './session-state.ts';

function gitBranch(root: string): string {
  try {
    return git(root, ['symbolic-ref', '--short', '-q', 'HEAD']).trim();
  } catch {
    return '';
  }
}

/**
 * Finds the branch that the main checkout is on.
 * @param profile The profile of the main checkout.
 * @returns The branch name, or undefined when HEAD is detached.
 */
export function currentBranch(profile: Profile): string | undefined {
  return gitBranch(profile.root) || undefined;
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
 * Puts the main checkout back on the branch that the session started from, before a landing.
 * @param profile The profile of the main checkout.
 * @param state The state of the session. A state without a branch changes nothing.
 * @returns The lines for the agent, empty when the checkout is on the branch.
 */
export function returnToBranch(profile: Profile, state: SessionState): string[] {
  const branch = state.branch;
  if (!branch) return [];
  return gitBranch(profile.root) === branch ? [] : switchGit(profile.root, branch);
}
