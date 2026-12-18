import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { git } from '@eskwisit/core';

const REBUILT = new Set([
  'node_modules', '.jj', '.hk', '.DS_Store',
  'dist', 'build', 'out', 'out-tsc', 'coverage', 'target', 'bin', 'obj', 'storybook-static', 'test-results', 'playwright-report', 'blob-report',
  '.nx', '.angular', '.turbo', '.cache', '.next', '.nuxt', '.svelte-kit', '.vite', '.parcel-cache', '.output', '.vercel', '.netlify', '.docusaurus', '.expo',
  '.eslintcache', '.stylelintcache', '.pytest_cache', '__pycache__', '.mypy_cache', '.ruff_cache', '.gradle', '.dart_tool', 'tmp', '.tmp',
]);
const REBUILT_EXT = ['.tsbuildinfo', '.log', '.pyc'];

const rebuilt = (path: string): boolean => path.split('/').some((part) => REBUILT.has(part) || REBUILT_EXT.some((e) => part.endsWith(e)));

/**
 * Lists the files in a worktree that git ignores, so that hk never removes them without a word. They never land, because a landing moves only the files that git sees.
 * Files that a tool makes again are not in the list: node_modules and the links to it, build and test output (dist, build, target, coverage, test-results, *.tsbuildinfo), tool and framework caches (.nx, .next, .eslintcache, __pycache__), logs, temp folders, the folders of jj and hk, and .DS_Store.
 * It reads the ignore rules of the repo with an empty index, so it works for a git worktree, a jj workspace and a plain folder.
 * @param root The main checkout.
 * @param dir The worktree.
 * @returns The paths relative to the worktree. A folder that git ignores as a whole ends with a slash.
 */
export function ignoredFiles(root: string, dir: string): string[] {
  if (!existsSync(dir)) return [];
  const gitDir = git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  const env = { GIT_INDEX_FILE: join(tmpdir(), `hk-no-index-${process.pid}`) };
  const out = git(dir, ['--git-dir', gitDir, '--work-tree', dir, 'ls-files', '-z', '-o', '-i', '--exclude-standard', '--directory'], env);
  return out.split('\0').filter((p) => p && !rebuilt(p));
}
