import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, delimiter, join } from 'node:path';

type Env = Record<string, string | undefined>;

const MARK = '__HK_PATH__';

/**
 * Tells if one of the folders of a PATH value has a node program.
 * @param path - The PATH value.
 * @returns True when a folder has node.
 */
export function hasNode(path: string): boolean {
  return path.split(delimiter).some((dir) => dir !== '' && existsSync(join(dir, 'node')));
}

/**
 * Gives the PATH of the login shell of the user, or an empty string.
 * @returns The PATH value.
 */
export function loginPath(): Promise<string> {
  const shell = process.env['SHELL'];
  if (!shell || process.platform === 'win32') return Promise.resolve('');
  return new Promise((done) => {
    execFile(shell, ['-ilc', `printf '${MARK}%s' "$PATH"`], { timeout: 5000 }, (err, stdout) => {
      done(err ? '' : (stdout.split(MARK).at(-1) ?? '').trim());
    });
  });
}

/**
 * Writes a node wrapper that starts the program of this process as node.
 * @param program - The path of the program.
 * @returns The folder of the wrapper.
 */
export function nodeWrapper(program: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'hk-node-'));
  writeFileSync(join(dir, 'node'), `#!/bin/sh\nELECTRON_RUN_AS_NODE=1 exec "${program}" "$@"\n`, { mode: 0o755 });
  return dir;
}

/**
 * Gives an environment with node on PATH. It adds the PATH of the login shell, then a node wrapper.
 * @param env - The environment of this process.
 * @param login - Gives the PATH of the login shell.
 * @param program - The program of this process.
 * @returns The environment for hk.
 */
export async function resolveEnv(env: Env, login: () => Promise<string> = loginPath, program = process.execPath): Promise<Env> {
  const own = env['PATH'] ?? '';
  if (hasNode(own)) return env;
  const path = [await login(), own].filter(Boolean).join(delimiter);
  if (hasNode(path)) return { ...env, PATH: path };
  return { ...env, PATH: [nodeWrapper(program), path].filter(Boolean).join(delimiter) };
}

let cachedPath: Promise<string | undefined> | undefined;

/**
 * Gives the current environment of this process for hk. It resolves the PATH one time for each process and reads the other variables at each call.
 * @returns The environment for hk.
 */
export async function hookEnv(): Promise<Env> {
  cachedPath ??= resolveEnv(process.env).then((env) => env['PATH']);
  let path = await cachedPath;
  if (path && lostWrapper(path)) {
    cachedPath = resolveEnv(process.env).then((env) => env['PATH']);
    path = await cachedPath;
  }
  return { ...process.env, PATH: path };
}

/**
 * Tells if a PATH value has a node wrapper folder of hk that is gone, for example because the temp sweep of another session removed it.
 * @param path - The PATH value.
 * @returns True when a wrapper folder has no node program any more.
 */
export const lostWrapper = (path: string): boolean =>
  path.split(delimiter).some((dir) => basename(dir).startsWith('hk-node-') && !existsSync(join(dir, 'node')));
