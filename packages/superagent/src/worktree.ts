import { execFileSync } from 'node:child_process';
import { appendFileSync, chmodSync, existsSync, globSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { DIFF, git, gitRaw, writeTree } from '@eskwisit/harness';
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

function linkModules(root: string, dir: string) {
  const found = globSync(['node_modules', '*/node_modules', '*/*/node_modules', '*/*/*/node_modules'], { cwd: root });
  for (const rel of found.filter((p) => p.split('node_modules').length === 2)) {
    const target = join(dir, rel);
    if (existsSync(target) || !existsSync(dirname(target))) continue;
    symlinkSync(join(root, rel), target, 'dir');
  }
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

export function land(root: string, base: string, tree: string): { ok: boolean; out: string } {
  const patch = gitRaw(root, [...DIFF, '--binary', base, tree]);
  if (!patch) return { ok: true, out: '' };
  try {
    execFileSync('git', ['apply', '--whitespace=nowarn', '-'], { cwd: root, input: patch, stdio: ['pipe', 'pipe', 'pipe'] });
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
