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
  return reattach(root, hasJj);
}

function reattach(root: string, hasJj: () => boolean): string[] {
  if (!usesJj({ root }, hasJj) || git(root, ['branch', '--show-current']) || busy(root)) return [];
  const branch = attachHead(root);
  return branch ? [`hk put git back on the branch ${branch}.`] : [];
}

const JJ_CALL = /(^|[;&|(]\s*)jj\s/;

/**
 * Puts a detached git HEAD back on its branch after a shell command of the agent that runs jj, for example `jj new`.
 * @param root - The repo root.
 * @param command - The shell command that ran.
 * @param hasJj - Tells if jj runs on this machine.
 * @returns The line that tells the agent what hk changed, or null.
 */
export function jjAfterShell(root: string, command: string, hasJj: () => boolean): string | null {
  return JJ_CALL.test(command.trim()) ? (reattach(root, hasJj)[0] ?? null) : null;
}
