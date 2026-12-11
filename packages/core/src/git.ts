import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type Change = { path: string; status: 'A' | 'M' | 'D' };
export type Added = Map<string, { line: number; text: string }[]>;
export type Snapshot = { base: string; tree: string; changes: Change[]; added: Added };

export const gitRaw = (cwd: string, args: string[], env?: NodeJS.ProcessEnv): string =>
  execFileSync('git', ['-c', 'core.quotePath=false', '-c', 'color.ui=false', ...args], {
    cwd,
    env: env ? { ...process.env, ...env } : process.env,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    maxBuffer: 256 * 1024 * 1024,
  });

export const git = (cwd: string, args: string[], env?: NodeJS.ProcessEnv): string => gitRaw(cwd, args, env).trimEnd();

export const DIFF = ['diff', '--no-ext-diff', '--no-color', '--no-renames', '--src-prefix=a/', '--dst-prefix=b/'];

export const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

const hasHead = (cwd: string) => {
  try {
    git(cwd, ['rev-parse', '--verify', '-q', 'HEAD']);
    return true;
  } catch {
    return false;
  }
};

export function resolveBase(cwd: string, ref: string): string {
  if (!hasHead(cwd)) return EMPTY_TREE;
  try {
    return git(cwd, ['merge-base', ref, 'HEAD']);
  } catch {
    return git(cwd, ['rev-parse', 'HEAD']);
  }
}

export function writeTree(cwd: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'hk-index-'));
  const env = { GIT_INDEX_FILE: join(dir, 'index') };
  try {
    git(cwd, hasHead(cwd) ? ['read-tree', 'HEAD'] : ['read-tree', '--empty'], env);
    git(cwd, ['add', '-A', '--', '.', ':(exclude,glob)**/node_modules/**'], env);
    return git(cwd, ['write-tree'], env);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function snapshot(cwd: string, base: string): Snapshot {
  const tree = writeTree(cwd);
  return { base, tree, changes: changes(cwd, base, tree), added: addedLines(cwd, base, tree) };
}

function changes(cwd: string, base: string, tree: string): Change[] {
  const parts = gitRaw(cwd, [...DIFF, '--name-status', '-z', base, tree]).split('\0').filter(Boolean);
  const out: Change[] = [];
  for (let i = 0; i + 1 < parts.length; i += 2) out.push({ path: parts[i + 1]!, status: parts[i]![0] as Change['status'] });
  return out;
}

function addedLines(cwd: string, base: string, tree: string): Added {
  const out: Added = new Map();
  let file = '';
  let line = 0;
  let header = false;
  for (const raw of gitRaw(cwd, [...DIFF, '-U0', base, tree]).split('\n')) {
    if (raw.startsWith('diff --git ')) header = true;
    else if (header && raw.startsWith('+++ ')) file = raw === '+++ /dev/null' ? '' : raw.slice(6).replace(/\t$/, '');
    else if (raw.startsWith('@@')) {
      header = false;
      line = Number(/\+(\d+)/.exec(raw)?.[1] ?? 0);
    } else if (!header && raw.startsWith('+') && file) {
      const list = out.get(file) ?? [];
      list.push({ line: line++, text: raw.slice(1) });
      out.set(file, list);
    }
  }
  return out;
}

/**
 * Gives the default branch of the origin remote as the base ref, for example origin/master.
 * @param cwd - The repo root.
 * @returns The ref of origin/HEAD, or origin/main when git does not know it.
 */
export function defaultBase(cwd: string): string {
  try {
    const ref = execFileSync('git', ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return ref || 'origin/main';
  } catch {
    return 'origin/main';
  }
}
