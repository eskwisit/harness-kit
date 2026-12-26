import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

const folder = (session: string) => session.replace(/[^\w-]/g, '_');

function save(root: string, session: string, text: string): string {
  const dir = join(root, folder(session));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, `${createHash('sha256').update(text).digest('hex').slice(0, 12)}.txt`);
  writeFileSync(file, text, { mode: 0o600 });
  return file;
}

function prune(root: string, session: string): void {
  try {
    const limit = Date.now() - KEEP_MS;
    for (const name of readdirSync(root)) {
      if (name === '.gitignore' || name === folder(session)) continue;
      try {
        if (statSync(join(root, name)).mtimeMs < limit) rmSync(join(root, name), { recursive: true, force: true });
      } catch {
        continue;
      }
    }
  } catch {
    return;
  }
}

/**
 * Gives the folder of the full tool output in the working folder of the agent.
 *
 * @param cwd - The working folder of the agent.
 * @returns The absolute path of `<cwd>/.hk/mumble`.
 */
export function localRoot(cwd: string = process.cwd()): string {
  return join(resolve(cwd), '.hk', 'mumble');
}

/**
 * Writes the full tool output to `<cwd>/.hk/mumble/<session>/<hash>.txt`. The folder ignores itself in git, and session folders older than 7 days go away.
 * When the working folder is not writable, it writes to the temporary folder of the system.
 *
 * @param session - The session of the agent.
 * @param text - The full tool output.
 * @param cwd - The working folder of the agent. Default: the working folder of the process.
 * @returns The absolute path of the file, or null when no write is possible.
 */
export function store(session: string, text: string, cwd: string = process.cwd()): string | null {
  const root = localRoot(cwd);
  try {
    mkdirSync(root, { recursive: true, mode: 0o700 });
    if (!existsSync(join(root, '.gitignore'))) writeFileSync(join(root, '.gitignore'), '*\n');
    const file = save(root, session, text);
    prune(root, session);
    return file;
  } catch {
    try {
      return save(join(tmpdir(), 'mumble'), session, text);
    } catch {
      return null;
    }
  }
}
