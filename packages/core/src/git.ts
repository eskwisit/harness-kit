import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type Change = { path: string; status: 'A' | 'M' | 'D' };
export type Added = Map<string, { line: number; text: string }[]>;
export type Snapshot = { base: string; tree: string; changes: Change[]; added: Added };

const DEFAULT_GIT_TIMEOUT_MS = 120_000;

/**
 * Gives the time limit of one git call. The env var HK_GIT_TIMEOUT_MS overrides the default of 120000 ms when it is a positive number.
 * @param env - The environment to read.
 * @returns The limit in milliseconds.
 */
export function gitTimeoutMs(env: NodeJS.ProcessEnv = process.env): number {
  const value = Number(env['HK_GIT_TIMEOUT_MS']);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_GIT_TIMEOUT_MS;
}

/**
 * Gives the options that bound a git child process: a time limit and a SIGKILL when it passes.
 * @param env - The environment to read.
 * @returns The `timeout` and `killSignal` options.
 */
export const gitLimits = (env: NodeJS.ProcessEnv = process.env): { timeout: number; killSignal: 'SIGKILL' } => ({ timeout: gitTimeoutMs(env), killSignal: 'SIGKILL' });

/**
 * Tells why a git child process failed. A process that the time limit killed gives a message that names the limit.
 * @param e - The error that execFileSync threw.
 * @param fallback - The text to use when the error has no output.
 * @returns The failure text.
 */
export function gitFailure(e: unknown, fallback: string): string {
  const err = e as { code?: string; stderr?: Buffer | string; stdout?: Buffer | string };
  if (err.code === 'ETIMEDOUT') return `git timed out after ${gitTimeoutMs()} ms`;
  return `${err.stderr ?? ''}${err.stdout ?? ''}`.trim() || fallback;
}

export const gitRaw = (cwd: string, args: string[], env?: NodeJS.ProcessEnv, input?: string): string =>
  execFileSync('git', ['-c', 'core.quotePath=false', '-c', 'color.ui=false', ...args], {
    cwd,
    input,
    env: env ? { ...process.env, ...env } : process.env,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    maxBuffer: 256 * 1024 * 1024,
    ...gitLimits(),
  });

export const git = (cwd: string, args: string[], env?: NodeJS.ProcessEnv): string => gitRaw(cwd, args, env).trimEnd();

/**
 * Hashes many files with one git call.
 * @param root - The repo root.
 * @param paths - The paths relative to the root; missing files are left out of the result.
 * @returns A map from each existing path to its blob hash.
 */
export function hashFiles(root: string, paths: string[]): Map<string, string> {
  const found = paths.filter((p) => existsSync(join(root, p)));
  const out = new Map<string, string>();
  if (found.length === 0) return out;
  const lines = gitRaw(root, ['hash-object', '--stdin-paths'], undefined, `${found.join('\n')}\n`).trimEnd().split('\n');
  found.forEach((p, i) => {
    if (lines[i]) out.set(p, lines[i]);
  });
  return out;
}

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

export function writeTree(cwd: string, files?: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'hk-index-'));
  const env = { GIT_INDEX_FILE: join(dir, 'index') };
  try {
    git(cwd, hasHead(cwd) ? ['read-tree', 'HEAD'] : ['read-tree', '--empty'], env);
    git(cwd, ['add', '-A', '--', ...(files ?? ['.', ':(exclude,glob)**/node_modules/**'])], env);
    return git(cwd, ['write-tree'], env);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Snapshots the working tree against a base.
 * @param cwd - The repo root.
 * @param base - The base commit or tree.
 * @param files - Optional paths; when given, only these paths count as changed.
 * @returns The tree, changes and added lines.
 */
export function snapshot(cwd: string, base: string, files?: string[]): Snapshot {
  const tree = writeTree(cwd, files);
  const scope = files ? ['--', ...files] : [];
  return { base, tree, changes: changes(cwd, base, tree, scope), added: addedLines(cwd, base, tree, scope) };
}

function changes(cwd: string, base: string, tree: string, scope: string[]): Change[] {
  const parts = gitRaw(cwd, [...DIFF, '--name-status', '-z', base, tree, ...scope]).split('\0').filter(Boolean);
  const out: Change[] = [];
  for (let i = 0; i + 1 < parts.length; i += 2) out.push({ path: parts[i + 1]!, status: parts[i]![0] as Change['status'] });
  return out;
}

function addedLines(cwd: string, base: string, tree: string, scope: string[]): Added {
  const out: Added = new Map();
  let file = '';
  let line = 0;
  let header = false;
  for (const raw of gitRaw(cwd, [...DIFF, '-U0', base, tree, ...scope]).split('\n')) {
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
    const ref = execFileSync('git', ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], ...gitLimits() }).trim();
    return ref || 'origin/main';
  } catch {
    return 'origin/main';
  }
}
