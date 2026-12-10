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

let installed: boolean | undefined;

/**
 * Tells if the jj program runs on this machine. The result is kept for the process.
 * @returns True when `jj --version` runs.
 */
export function jjInstalled(): boolean {
  if (installed === undefined) {
    try {
      execFileSync('jj', ['--version'], { stdio: 'ignore' });
      installed = true;
    } catch {
      installed = false;
    }
  }
  return installed;
}

/**
 * Tells if hk records history with jj: the repo is a colocated jj repo and jj runs. Else hk uses git.
 * @param profile The repo profile.
 * @param hasJj Tells if jj runs on this machine.
 * @returns True for jj, false for git.
 */
export function usesJj(profile: Pick<Profile, 'root'>, hasJj: () => boolean = jjInstalled): boolean {
  return existsSync(join(profile.root, '.jj')) && existsSync(join(profile.root, '.git')) && hasJj();
}

/**
 * Makes a jj fileset that matches the given workspace-relative paths and the files under them.
 * @param paths The paths, relative to the repo root.
 * @returns One fileset expression.
 */
export const fileset = (paths: string[]): string =>
  paths.map((p) => `root:"${p.replace(/\/$/, '').replace(/[\\"]/g, (c) => `\\${c}`)}"`).join(' | ');

const gitConfig = (cwd: string, key: string): string => {
  try {
    return execFileSync('git', ['config', '--get', key], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
};

/**
 * Makes the jj arguments that sign each new commit with gpg. They use the name, the email, the gpg program and the key of git.
 * @param cwd - The folder of the repo.
 * @returns The `--config` arguments to put before the jj command.
 */
export function jjSigning(cwd: string): string[] {
  const program = gitConfig(cwd, 'gpg.program');
  const name = gitConfig(cwd, 'user.name');
  const email = gitConfig(cwd, 'user.email');
  const key = gitConfig(cwd, 'user.signingkey') || email;
  const values = [
    ...(name ? [`user.name=${name}`] : []),
    ...(email ? [`user.email=${email}`] : []),
    'signing.behavior=own',
    'signing.backend=gpg',
    ...(program ? [`signing.backends.gpg.program=${program}`] : []),
    ...(key ? [`signing.key=${key}`] : []),
  ];
  return values.flatMap((v) => ['--config', v]);
}
