import { mkdirSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { git, jj, jjSigning, writeTree } from '@eskwisit/core';
import { assertWorkspace, changeId, freeze, isConflicted, isEmpty, sweepFrozen, sync, tryLand } from './jj-ops.ts';
import { withLandLock } from './land-lock.ts';
import { linkModules } from './link-modules.ts';
import type { Ticket } from './store.ts';
import { workspaceName } from './workspace-name.ts';
import { excludeNames, ignoredWarning, treeDir, type Tree } from './worktree.ts';

/**
 * Makes a jj workspace at a folder. It starts on a frozen copy of the main change, so it has the uncommitted work of the main checkout, and links the node_modules folders.
 * @param root The main checkout.
 * @param dir The folder of the new workspace.
 * @param ignore Names to add to the git exclude file of the repo, so that the main checkout does not see them.
 * @param change A conflicted change to start on instead of the frozen copy. jj puts its conflict markers in the files.
 * @returns The folder and the tree that the workspace started from.
 */
export function createWorkspace(root: string, dir: string, ignore: string[] = [], change?: string): Tree {
  excludeNames(root, ['node_modules', ...ignore]);
  const parent = change ?? freeze(root);
  mkdirSync(dirname(dir), { recursive: true });
  jj(root, ['workspace', 'add', '--name', workspaceName(dir), '-r', parent, dir]);
  assertWorkspace(dir);
  const warnings = linkModules(root, dir);
  return { dir, base: writeTree(dir), warnings };
}

/**
 * Forgets a jj workspace, drops its change and removes its folder. A workspace with files that git ignores stays, with a warning, see {@link ignoredWarning}.
 * @param root The main checkout.
 * @param dir The folder of the workspace.
 * @returns The warning when the workspace stays, or null when hk removed it.
 */
export function removeWorkspace(root: string, dir: string): string | null {
  const kept = ignoredWarning(root, dir);
  if (kept) return kept;
  const name = workspaceName(dir);
  try {
    const wc = changeId(root, `${name}@`);
    jj(root, ['workspace', 'forget', name]);
    jj(root, ['abandon', '--retain-bookmarks', wc]);
  } catch {
    rmSync(dir, { recursive: true, force: true });
  }
  rmSync(dir, { recursive: true, force: true });
  git(root, ['worktree', 'prune']);
  sweepFrozen(root);
  return null;
}

/**
 * Tells if a folder is a jj workspace of the repo.
 * @param root The main checkout.
 * @param dir The folder.
 * @returns True when jj lists the workspace of the folder.
 */
export function isWorkspace(root: string, dir: string): boolean {
  try {
    return jj(root, ['workspace', 'list', '-T', 'name ++ "\\n"']).split('\n').includes(workspaceName(dir));
  } catch {
    return false;
  }
}

/**
 * Removes the jj workspace of a ticket of hk run.
 * @param root The main checkout.
 * @param id The ticket id.
 */
export const removeTicketWorkspace = (root: string, id: string): string | null => removeWorkspace(root, treeDir(root, id));

function resolveMerger(root: string, wc: string, change: string, sign: boolean): string | null {
  jj(root, [...(sign ? jjSigning(root) : []), 'squash', '--from', wc, '--into', change, '-u']);
  return isConflicted(root, change) ? 'conflict markers remain in the merged change' : null;
}

function landLocked(root: string, t: Ticket, message: string, sign: boolean): { ok: boolean; out: string; change?: string } {
  const dir = treeDir(root, t.id);
  sync(dir);
  const wc = changeId(dir);
  const change = t.merge?.change;
  const left = change ? resolveMerger(root, wc, change, sign) : null;
  if (left) return { ok: false, out: left };
  const source = change ?? wc;
  if (isEmpty(root, source)) return { ok: true, out: '' };
  const attempt = tryLand(root, source);
  if (!attempt.ok) {
    jj(root, ['describe', '-r', attempt.change, '-m', `hk ${t.id} conflict`]);
    return { ok: false, out: `jj conflict while landing ${t.id}`, change: attempt.change };
  }
  jj(root, ['new']);
  jj(root, [...(sign ? jjSigning(root) : []), 'squash', '--from', source, '--into', '@', '-m', message]);
  jj(root, ['new']);
  return { ok: true, out: '' };
}

/**
 * Lands the change of a proved ticket as its own jj change on top of the main change.
 * A merger ticket first squashes its resolution into the conflicted change that it works on.
 * When the change conflicts with the main checkout, the main checkout stays clean and a conflicted copy stays in the repo.
 * @param root The main checkout.
 * @param t The proved ticket.
 * @param message The jj description of the landed change.
 * @param sign Sign the jj change with the gpg key of git.
 * @returns ok false with the reason and the id of the conflicted change when the change does not land.
 */
export const landTicket = (root: string, t: Ticket, message: string, sign: boolean): { ok: boolean; out: string; change?: string } =>
  withLandLock(root, () => landLocked(root, t, message, sign));
