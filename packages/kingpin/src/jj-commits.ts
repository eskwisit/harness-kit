import { jj, jjSigning, type Profile } from '@eskwisit/core';
import { duplicate, duplicateAll, FROZEN, isConflicted } from './jj-ops.ts';

const frozenBases = (cwd: string): string => jj(cwd, ['log', '-r', `heads(::@ & description(exact:"${FROZEN}\\n"))`, '--no-graph', '-T', 'change_id']);

/**
 * Lists the commits that an agent made in a jj workspace: the changes below `@` that are not in the history of the frozen base. The frozen base and the working copy change are not in the list.
 * @param cwd The folder of the workspace. It must be the root of a jj workspace.
 * @returns The change ids, oldest first. Empty when the workspace has no frozen base.
 */
export function sessionChain(cwd: string): string[] {
  const base = frozenBases(cwd);
  if (!base) return [];
  return jj(cwd, ['log', '-r', `(${base}..@-) & ~empty()`, '--reversed', '--no-graph', '-T', 'change_id ++ "\\n"']).split('\n').filter(Boolean);
}

/**
 * Moves the commits that an agent made in a workspace into the working copy change of the workspace, so that a landing keeps their files.
 * @param cwd The folder of the workspace. It must be the root of a jj workspace.
 */
export function flattenCommits(cwd: string): void {
  const chain = sessionChain(cwd);
  if (chain.length) jj(cwd, ['squash', '--from', chain.join(' | '), '--into', '@', '-u']);
}

function appliesCleanly(root: string, set: string): boolean {
  const copies = duplicateAll(root, set, '@-');
  const all = copies.join(' | ');
  const tip = jj(root, ['log', '-r', `heads(${all})`, '--no-graph', '-T', 'change_id ++ "\\n"']).split('\n')[0]!;
  const extra: string[] = [];
  try {
    if (jj(root, ['log', '-r', `(${all}) & conflicts()`, '--no-graph', '-T', 'change_id']) !== '') return false;
    const top = duplicate(root, '@', tip);
    extra.push(top);
    return !isConflicted(root, top);
  } finally {
    jj(root, ['abandon', '--retain-bookmarks', [...copies, ...extra].join(' | ')]);
  }
}

/**
 * Lands the commits of a workspace as real commits on the branch of the main checkout. They go between the bookmark commit and the working copy change of the main checkout, which stays on top with its uncommitted work.
 * A try on copies first shows if they apply without a conflict, so a conflict leaves the main checkout as it was.
 * @param profile The profile of the main checkout.
 * @param chain The change ids of the commits, oldest first.
 * @param branch The bookmark that the main checkout is on.
 * @returns False when the main checkout is not right on top of the bookmark or the commits conflict. Nothing changed then. The commits are signed again when the profile signs and the key works, else they are unsigned.
 */
export function landChain(profile: Profile, chain: string[], branch: string): boolean {
  const root = profile.root;
  if (jj(root, ['log', '-r', `bookmarks(exact:"${branch}") & @-`, '--no-graph', '-T', 'change_id']) === '') return false;
  const set = chain.join(' | ');
  if (!appliesCleanly(root, set)) return false;
  const rebase = ['rebase', '-r', set, '--insert-before', '@'];
  try {
    jj(root, [...(profile.commit.sign !== false ? jjSigning(root) : []), ...rebase]);
  } catch {
    jj(root, rebase);
  }
  return true;
}
