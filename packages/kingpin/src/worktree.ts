import { execFileSync } from 'node:child_process';
import { appendFileSync, chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { DIFF, git, gitRaw, jj, jjSigning, writeTree } from '@eskwisit/core';
import { ignoredFiles } from './ignored-files.ts';
import { keptLine } from './kept-line.ts';
import { withLandLock } from './land-lock.ts';
import { linkModules } from './link-modules.ts';
import { hkDir } from './store.ts';
import { ticketWork } from './ticket-work.ts';

/** A worktree: its folder, the tree it started from, and the warnings of its setup, such as a main checkout without node_modules. */
export type Tree = { dir: string; base: string; warnings?: string[] };

export const treeDir = (root: string, id: string) =>
  join(tmpdir(), 'hk-worktrees', `${basename(root)}-${createHash('sha256').update(root).digest('hex').slice(0, 8)}`, id);

export function prepare(root: string, id: string): Tree {
  const dir = treeDir(root, id);
  if (existsSync(dir)) remove(root, id);
  return create(root, dir);
}

/**
 * Makes a detached git worktree at a folder. It starts from the current working tree of the main checkout, with its uncommitted changes, and links the node_modules folders.
 * @param root The main checkout.
 * @param dir The folder of the new worktree.
 * @param ignore Names to add to the git exclude file of the repo, so that the main checkout does not see them.
 * @returns The folder and the tree that the worktree started from.
 */
export function create(root: string, dir: string, ignore: string[] = []): Tree {
  excludeNames(root, ['node_modules', ...ignore]);
  const base = writeTree(root);
  git(root, ['worktree', 'add', '--detach', dir, 'HEAD']);
  const patch = gitRaw(root, [...DIFF, '--binary', 'HEAD', base]);
  if (patch) execFileSync('git', ['apply', '--whitespace=nowarn', '-'], { cwd: dir, input: patch });
  const warnings = linkModules(root, dir);
  return { dir, base, warnings };
}

/**
 * Adds names to the git exclude file of the repo, so that the main checkout does not see them.
 * @param root The main checkout.
 * @param names The names to add.
 */
export function excludeNames(root: string, names: string[]) {
  const file = git(root, ['rev-parse', '--path-format=absolute', '--git-path', 'info/exclude']);
  const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const missing = names.filter((n) => !text.split('\n').includes(n));
  if (!missing.length) return;
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${text && !text.endsWith('\n') ? '\n' : ''}${missing.join('\n')}\n`);
}

export const remove = (root: string, id: string): string | null => removeDir(root, treeDir(root, id));

/**
 * Gives the warning for a worktree that has files that git ignores. hk keeps such a worktree and never removes the files without a word, because they never land.
 * @param root The main checkout.
 * @param dir The worktree.
 * @returns The warning, or null when hk can remove the worktree.
 */
export function ignoredWarning(root: string, dir: string): string | null {
  const files = ignoredFiles(root, dir);
  return files.length ? keptLine(dir, 'files that git ignores, which never land', files) : null;
}

/**
 * Removes a git worktree and its folder. A worktree with files that git ignores stays, see {@link ignoredWarning}: hk keeps the folder and gives a warning, so that it never loses such files.
 * @param root The main checkout.
 * @param dir The folder of the worktree.
 * @returns The warning when the worktree stays, or null when hk removed it.
 */
export function removeDir(root: string, dir: string): string | null {
  const kept = ignoredWarning(root, dir);
  if (kept) return kept;
  try {
    git(root, ['worktree', 'remove', '--force', dir]);
  } catch {
    rmSync(dir, { recursive: true, force: true });
    git(root, ['worktree', 'prune']);
  }
  return null;
}

/**
 * Removes all the worktrees of the repo that hk run made, and the hk shim that the workers ran.
 * A worktree with work that did not land stays, and so does the folder of the worktrees.
 * @param root The main checkout.
 * @param drop Removes the worktree of one ticket id and gives a warning when it stays. It defaults to the git worktree remover.
 * @param held Tells what work that did not land the worktree of one ticket id has. It defaults to {@link ticketWork}.
 * @returns The warnings for the worktrees that stay.
 */
export function removeAll(
  root: string,
  drop: (root: string, id: string) => string | null = remove,
  held: (root: string, id: string, dir: string) => string | null = ticketWork,
): string[] {
  const dir = dirname(treeDir(root, 'x'));
  const warnings: string[] = [];
  for (const id of existsSync(dir) ? readdirSync(dir) : []) {
    if (id.includes('.kept-')) {
      warnings.push(`hk keeps ${join(dir, id)}: it holds work that did not land. Remove it yourself when you do not need it.`);
      continue;
    }
    const work = held(root, id, join(dir, id));
    const kept = work ? keptLine(join(dir, id), work) : drop(root, id);
    if (kept) warnings.push(kept);
  }
  if (!warnings.length) rmSync(dir, { recursive: true, force: true });
  git(root, ['worktree', 'prune']);
  rmSync(join(hkDir(root), 'bin'), { recursive: true, force: true });
  return warnings;
}

/**
 * Applies the change of a proved worktree to the main checkout.
 * With a jj description, the change lands as its own jj change between two `jj new` calls.
 * @param root The main checkout.
 * @param base The tree the worktree started from.
 * @param tree The proved tree of the worktree.
 * @param change The jj description of the landed change. Omit it for git.
 * @param sign Sign the jj change with the gpg key of git.
 * @returns ok false with the git apply error when the patch does not apply.
 */
export const land = (root: string, base: string, tree: string, change?: string, sign = false): { ok: boolean; out: string } =>
  withLandLock(root, () => landLocked(root, base, tree, change, sign));

function landLocked(root: string, base: string, tree: string, change: string | undefined, sign: boolean): { ok: boolean; out: string } {
  const patch = gitRaw(root, [...DIFF, '--binary', base, tree]);
  if (!patch) return { ok: true, out: '' };
  const apply = (args: string[]) => execFileSync('git', ['apply', '--whitespace=nowarn', ...args, '-'], { cwd: root, input: patch, stdio: ['pipe', 'pipe', 'pipe'] });
  try {
    if (change === undefined) apply([]);
    else {
      apply(['--check']);
      jj(root, ['new']);
      apply([]);
      jj(root, [...(sign ? jjSigning(root) : []), 'describe', '-m', change]);
      jj(root, ['new']);
    }
    return { ok: true, out: '' };
  } catch (e) {
    return { ok: false, out: String((e as { stderr?: Buffer }).stderr ?? e) };
  }
}

export function shim(root: string, cli: string): string {
  const bin = join(hkDir(root), 'bin');
  mkdirSync(bin, { recursive: true });
  const file = join(bin, 'hk');
  const flags = process.execArgv.map((a) => `"${a}"`).join(' ');
  writeFileSync(file, `#!/bin/sh\nexec "${process.execPath}" ${flags} "${cli}" "$@"\n`);
  chmodSync(file, 0o755);
  return bin;
}
