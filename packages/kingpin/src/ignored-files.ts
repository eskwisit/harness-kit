import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { git } from '@eskwisit/core';

const REBUILT = new Set([
  'node_modules', '.venv', '.build', '.hk', '.DS_Store',
  'dist', 'build', 'out', 'out-tsc', 'coverage', 'target', 'bin', 'obj', 'storybook-static', 'test-results', 'playwright-report', 'blob-report',
  '.nx', '.angular', '.turbo', '.cache', '.next', '.nuxt', '.svelte-kit', '.vite', '.parcel-cache', '.output', '.vercel', '.netlify', '.docusaurus', '.expo',
  'bundle', '.eslintcache', '.stylelintcache', '.pytest_cache', '__pycache__', '.mypy_cache', '.ruff_cache', '.gradle', '.dart_tool', 'tmp', '.tmp',
]);
const REBUILT_EXT = ['.tsbuildinfo', '.log', '.pyc'];

const LOCAL = 'settings.local.json';
const hkWrote = (dir: string, path: string): boolean => path === `.claude/${LOCAL}` || (path === '.claude/' && readdirSync(join(dir, path)).every((f) => f === LOCAL));

const isHusky = (path: string): boolean => /(^|\/)\.husky\/_\//.test(path);
const isJjPointer = (dir: string, path: string): boolean => path.startsWith('.jj/') && (statSync(join(dir, '.jj', 'repo'), { throwIfNoEntry: false })?.isFile() ?? false);

const rebuilt = (path: string): boolean => path.split('/').some((part) => REBUILT.has(part) || REBUILT_EXT.some((e) => part.endsWith(e)));

function headOf(dir: string): string | null {
  if (!existsSync(join(dir, '.git'))) return null;
  try {
    return git(dir, ['rev-parse', '--verify', '-q', 'HEAD']);
  } catch {
    return null;
  }
}

/**
 * Lists the files in a worktree that git ignores, so that hk never removes them without a word. They never land, because a landing moves only the files that git sees.
 * Files that a tool makes again are not in the list: node_modules and the links to it, virtual environments (.venv), the husky shims (.husky/_), the .jj folder that only points to the jj repo of the main checkout, build and test output (dist, build, .build, bundle, target, coverage, test-results, *.tsbuildinfo), the local agent settings that hk writes (.claude/settings.local.json), tool and framework caches (.nx, .next, .eslintcache, __pycache__), logs, temp folders, the folder of hk, and .DS_Store.
 * A file of the commit of the worktree is not in the list, also when an ignore rule matches it: a landing sees its changes. A file that is only staged is in the list.
 * It works for a git worktree and a plain folder.
 * @param root The main checkout.
 * @param dir The worktree.
 * @returns The paths relative to the worktree. A folder that git ignores as a whole ends with a slash.
 */
export function ignoredFiles(root: string, dir: string): string[] {
  if (!existsSync(dir)) return [];
  const gitDir = git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  const temp = mkdtempSync(join(tmpdir(), 'hk-ignored-'));
  const env = { GIT_INDEX_FILE: join(temp, 'index') };
  try {
    const head = headOf(dir);
    if (head) git(root, ['read-tree', head], env);
    const out = git(dir, ['--git-dir', gitDir, '--work-tree', dir, 'ls-files', '-z', '-o', '-i', '--exclude-standard', '--directory'], env);
    return out.split('\0').filter((p) => p && !hkWrote(dir, p) && !rebuilt(p) && !isHusky(p) && !isJjPointer(dir, p));
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
