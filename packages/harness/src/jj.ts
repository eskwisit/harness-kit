import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Profile } from './profile.ts';

/**
 * Runs one jj command and returns its trimmed output.
 * @param cwd The folder in which jj runs.
 * @param args The jj arguments.
 * @returns The output without the last newline.
 */
export const jj = (cwd: string, args: string[]): string =>
  execFileSync('jj', ['--no-pager', '--color=never', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024 }).trimEnd();

/**
 * Tells if hk must record history with jj. The repo must set "vcs": "jj" in harness.json and be a colocated jj repo.
 * @param profile The repo profile.
 * @returns True for jj, false for git.
 * @throws When harness.json asks for jj and the repo has no .jj folder.
 */
export function usesJj(profile: Pick<Profile, 'root' | 'vcs'>): boolean {
  if (profile.vcs !== 'jj') return false;
  if (!existsSync(join(profile.root, '.jj'))) throw new Error('harness.json has "vcs": "jj", but .jj is missing. Run: jj git init --colocate');
  return true;
}

/**
 * Makes a jj fileset that matches the given workspace-relative paths and the files under them.
 * @param paths The paths, relative to the repo root.
 * @returns One fileset expression.
 */
export const fileset = (paths: string[]): string =>
  paths.map((p) => `root:"${p.replace(/\/$/, '').replace(/[\\"]/g, (c) => `\\${c}`)}"`).join(' | ');
