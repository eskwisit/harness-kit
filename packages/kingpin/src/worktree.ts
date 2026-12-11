import { execFileSync } from 'node:child_process';
import { appendFileSync, chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { DIFF, git, gitRaw, jj, jjSigning, writeTree } from '@eskwisit/core';
import { linkModules } from './link-modules.ts';
import { hkDir } from './store.ts';

export type Tree = { dir: string; base: string };

export const treeDir = (root: string, id: string) =>
  join(tmpdir(), 'hk-worktrees', `${basename(root)}-${createHash('sha256').update(root).digest('hex').slice(0, 8)}`, id);

export function prepare(root: string, id: string): Tree {
  const dir = treeDir(root, id);
  if (existsSync(dir)) remove(root, id);
  const base = writeTree(root);
  git(root, ['worktree', 'add', '--detach', dir, 'HEAD']);
  const patch = gitRaw(root, [...DIFF, '--binary', 'HEAD', base]);
  if (patch) execFileSync('git', ['apply', '--whitespace=nowarn', '-'], { cwd: dir, input: patch });
  excludeModules(root);
  linkModules(root, dir);
  return { dir, base };
}

function excludeModules(root: string) {
  const file = git(root, ['rev-parse', '--path-format=absolute', '--git-path', 'info/exclude']);
  const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  if (text.split('\n').includes('node_modules')) return;
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${text && !text.endsWith('\n') ? '\n' : ''}node_modules\n`);
}

export function remove(root: string, id: string) {
  const dir = treeDir(root, id);
  try {
    git(root, ['worktree', 'remove', '--force', dir]);
  } catch {
    rmSync(dir, { recursive: true, force: true });
    git(root, ['worktree', 'prune']);
  }
}

/**
 * Removes all the worktrees of the repo that hk run made, and the hk shim that the workers ran.
 * @param root The main checkout.
 */
export function removeAll(root: string) {
  const dir = dirname(treeDir(root, 'x'));
  for (const id of existsSync(dir) ? readdirSync(dir) : []) remove(root, id);
  rmSync(dir, { recursive: true, force: true });
  git(root, ['worktree', 'prune']);
  rmSync(join(hkDir(root), 'bin'), { recursive: true, force: true });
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
export function land(root: string, base: string, tree: string, change?: string, sign = false): { ok: boolean; out: string } {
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
