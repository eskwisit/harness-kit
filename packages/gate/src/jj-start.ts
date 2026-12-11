import { existsSync } from 'node:fs';
import { attachHead, colocateJj, git, usesJj } from '@eskwisit/core';

const BUSY = ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply'];

const busy = (root: string): boolean => BUSY.some((f) => existsSync(git(root, ['rev-parse', '--path-format=absolute', '--git-path', f])));

/**
 * Prepares jj at the start of a session. It makes the repo a colocated jj repo, or it puts a detached git HEAD back on its branch.
 * It does not change HEAD during a merge, a rebase, a cherry-pick or a revert.
 * @param root - The repo root.
 * @param hasJj - Tells if jj runs on this machine.
 * @returns The lines that tell the agent what hk changed.
 */
export function jjStart(root: string, hasJj: () => boolean): string[] {
  if (colocateJj(root, hasJj)) return ['hk started jj in this repo (jj git init --colocate). hk now records history with jj.'];
  if (!usesJj({ root }, hasJj) || git(root, ['branch', '--show-current']) || busy(root)) return [];
  const branch = attachHead(root);
  return branch ? [`hk put git back on the branch ${branch}.`] : [];
}
