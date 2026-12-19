import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { FROZEN_BASE, jj } from '@eskwisit/core';
import { rescueBookmarks } from './rescue-bookmarks.ts';

/** The description of a frozen copy of the main change. A workspace starts on a frozen copy, so a later change of the main change does not rewrite the base of the workspace. */
export const FROZEN = FROZEN_BASE;

/**
 * Copies jj changes as new changes.
 * @param cwd A folder of the repo.
 * @param rev The revset of the changes to copy.
 * @param onto The revset of the parent of the copies. Omit it to keep the parents of the originals.
 * @returns The change ids of the copies, in the order that jj lists them.
 */
export function duplicateAll(cwd: string, rev: string, onto?: string): string[] {
  const args = ['--no-pager', '--color=never', 'duplicate', '-r', rev, ...(onto ? ['-d', onto] : [])];
  const res = spawnSync('jj', args, { cwd, encoding: 'utf8' });
  const ids = [...`${res.stdout}${res.stderr}`.matchAll(/^Duplicated \w+ as (\w+)/gm)].map((m) => m[1]!);
  if (res.status !== 0 || !ids.length) throw new Error(`jj duplicate failed: ${res.stderr}`);
  return ids;
}

/**
 * Copies a jj change as a new change.
 * @param cwd A folder of the repo.
 * @param rev The revset of the change to copy.
 * @param onto The revset of the parent of the copy. Omit it to keep the parent of the original.
 * @returns The change id of the copy.
 */
export const duplicate = (cwd: string, rev: string, onto?: string): string => duplicateAll(cwd, rev, onto)[0]!;

/**
 * Makes a frozen copy of the working copy change of the main checkout, with its uncommitted work.
 * @param root The main checkout.
 * @returns The change id of the copy.
 */
export function freeze(root: string): string {
  const copy = duplicate(root, '@');
  jj(root, ['describe', '-r', copy, '-m', FROZEN]);
  return copy;
}

/**
 * Abandons the frozen copies that no change uses any more. A bookmark on a frozen copy first moves to the user change below it.
 * @param root The main checkout.
 */
export function sweepFrozen(root: string): void {
  try {
    rescueBookmarks(root, FROZEN);
    jj(root, ['abandon', '--retain-bookmarks', `description(exact:"${FROZEN}\\n") & heads(all())`]);
  } catch {
    return;
  }
}

/**
 * Gives the change id of a revision.
 * @param cwd A folder of the repo. The folder of a workspace gives its own `@`.
 * @param rev The revset of one change.
 * @returns The change id.
 */
export const changeId = (cwd: string, rev = '@'): string => jj(cwd, ['log', '-r', rev, '--no-graph', '-T', 'change_id']);

/**
 * Tells if a change has a conflict.
 * @param cwd A folder of the repo.
 * @param rev The revset of one change.
 * @returns True when the change has a conflict.
 */
export const isConflicted = (cwd: string, rev = '@'): boolean => jj(cwd, ['log', '-r', rev, '--no-graph', '-T', 'conflict']) === 'true';

/**
 * Tells if a change has no file change.
 * @param cwd A folder of the repo.
 * @param rev The revset of one change.
 * @returns True when the change is empty.
 */
export const isEmpty = (cwd: string, rev = '@'): boolean => jj(cwd, ['log', '-r', rev, '--no-graph', '-T', 'empty']) === 'true';

/**
 * Gives the files that have a conflict in a change.
 * @param cwd A folder of the repo.
 * @param rev The revset of one change.
 * @returns The paths, empty when the change has no conflict.
 */
export function conflictedPaths(cwd: string, rev = '@'): string[] {
  try {
    return jj(cwd, ['resolve', '--list', '-r', rev]).split('\n').filter(Boolean).map((l) => l.replace(/\s+\d+-sided conflict.*$/, ''));
  } catch {
    return [];
  }
}

const workspaceRoot = (dir: string): string => {
  try {
    return jj(dir, ['workspace', 'root']);
  } catch {
    return '';
  }
};

/**
 * Checks that a folder is the root of a jj workspace. jj run in another folder would act on the workspace above it, which is the main checkout.
 * @param dir The folder that a jj call targets.
 * @throws When the folder is not the root of a jj workspace.
 */
export function assertWorkspace(dir: string): void {
  const root = existsSync(dir) ? workspaceRoot(dir) : '';
  if (!root || realpathSync(root) !== realpathSync(dir)) throw new Error(`hk: ${dir} is not a jj workspace folder, so hk does not run jj there`);
}

/**
 * Tells if a frozen copy of the main change is an ancestor of the working copy change.
 * @param root The main checkout.
 * @returns True when a frozen copy is in the history of `@`.
 */
export const frozenInHistory = (root: string): boolean =>
  jj(root, ['log', '-r', `description(exact:"${FROZEN}\\n") & ::@`, '--no-graph', '-T', 'change_id']) !== '';

/**
 * Records the files of a workspace in its change. A workspace that another workspace rewrote is updated first.
 * @param cwd The folder of the workspace. It must be the root of a jj workspace.
 */
export function sync(cwd: string): void {
  assertWorkspace(cwd);
  try {
    jj(cwd, ['status']);
  } catch {
    jj(cwd, ['workspace', 'update-stale']);
  }
}

/** The result of a try to land a change: it lands without a conflict, or it conflicts and the conflicted copy has this change id. */
export type Attempt = { ok: true } | { ok: false; change: string };

/**
 * Tries a change on a frozen copy of the main change, without touching the main checkout.
 * @param root The main checkout.
 * @param change The change to land.
 * @returns ok when the copy has no conflict. Else the change id of the conflicted copy, which stays in the repo.
 */
export function tryLand(root: string, change: string): Attempt {
  const base = freeze(root);
  const copy = duplicate(root, change, base);
  if (isConflicted(root, copy)) return { ok: false, change: copy };
  jj(root, ['abandon', '--retain-bookmarks', copy, base]);
  return { ok: true };
}
