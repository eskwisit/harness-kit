import { execFileSync } from 'node:child_process';
import { DIFF, git, gitLimits, gitRaw, writeTree } from '@eskwisit/core';

/**
 * Merges two trees that both changed from a common base, without touching a working tree.
 * @param root A checkout of the repo.
 * @param base The common base tree.
 * @param ours The tree of the main checkout.
 * @param theirs The tree of the session.
 * @returns The merged tree, or null when the changes conflict.
 */
export function mergeTrees(root: string, base: string, ours: string, theirs: string): string | null {
  try {
    return git(root, ['merge-tree', '--write-tree', `--merge-base=${base}`, ours, theirs]).split('\n')[0] ?? null;
  } catch {
    return null;
  }
}

/**
 * Applies the diff between two trees to the working tree of a checkout. The working tree must match `from`.
 * @param dir The checkout.
 * @param from The tree that the working tree matches.
 * @param to The tree to reach.
 * @returns False when the patch does not apply.
 */
export function applyDiff(dir: string, from: string, to: string): boolean {
  const patch = gitRaw(dir, [...DIFF, '--binary', from, to]);
  if (!patch) return true;
  try {
    execFileSync('git', ['apply', '--whitespace=nowarn', '-'], { cwd: dir, input: patch, stdio: ['pipe', 'pipe', 'pipe'], ...gitLimits() });
    return true;
  } catch {
    return false;
  }
}

/**
 * Gives the paths that differ between two trees.
 * @param root A checkout of the repo.
 * @param from The first tree.
 * @param to The second tree.
 * @returns The paths.
 */
export const changedPaths = (root: string, from: string, to: string): string[] =>
  git(root, [...DIFF, '--name-only', from, to]).split('\n').filter(Boolean);

/**
 * Makes the session worktree equal to the current state of the main checkout, and keeps the changes that the session made after `landed`.
 * @param root The main checkout.
 * @param dir The session worktree.
 * @param landed The tree of the worktree that the landing used.
 * @returns The new base of the session, or null when the worktree could not change and keeps its old base.
 */
export function resync(root: string, dir: string, landed: string): string | null {
  const tree = writeTree(root);
  const head = git(root, ['rev-parse', 'HEAD']);
  const current = writeTree(dir);
  const target = current === landed ? tree : mergeTrees(root, landed, tree, current);
  if (!target) return null;
  git(dir, ['reset', '--hard', '-q', head]);
  git(dir, ['clean', '-fdq']);
  if (applyDiff(dir, head, target)) return tree;
  if (current === landed) return git(root, ['rev-parse', `${head}^{tree}`]);
  git(dir, ['reset', '--hard', '-q', head]);
  git(dir, ['clean', '-fdq']);
  if (!applyDiff(dir, head, current)) throw new Error(`hk could not restore the session checkout ${dir}`);
  return null;
}
