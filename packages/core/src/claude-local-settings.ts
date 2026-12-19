import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { mergePermissions } from './agent-permissions.ts';
import { git } from './git.ts';
import { readOwned, recordOwned } from './owned-settings.ts';
import { mainRoot, SESSIONS_DIR } from './session.ts';

/** The local Claude Code settings file of a checkout. It holds the settings of this machine, so git must ignore it. */
export const CLAUDE_LOCAL_SETTINGS = '.claude/settings.local.json';

const real = (path: string): string => {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
};

/**
 * Gives the folders that hk makes Claude Code read outside its checkout: the session worktrees of the main checkout.
 * @param root - The checkout root. In a session worktree, hk uses the main checkout.
 * @param sessions - True when the agent sessions get their own worktree.
 * @returns The absolute folders, as given and with symbolic links resolved, without duplicates.
 */
export function claudeDirectories(root: string, sessions: boolean): string[] {
  if (!sessions) return [];
  const main = mainRoot(root);
  return [...new Set([join(main, SESSIONS_DIR), join(real(main), SESSIONS_DIR)])];
}

function ignored(root: string): boolean {
  try {
    git(root, ['check-ignore', '-q', '--no-index', CLAUDE_LOCAL_SETTINGS]);
    return true;
  } catch {
    return false;
  }
}

function tracked(root: string): boolean {
  try {
    git(root, ['ls-files', '--error-unmatch', CLAUDE_LOCAL_SETTINGS]);
    return true;
  } catch {
    return false;
  }
}

function ignore(root: string): boolean {
  if (tracked(root)) return false;
  if (ignored(root)) return true;
  try {
    const file = join(git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']), 'info', 'exclude');
    mkdirSync(dirname(file), { recursive: true });
    const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
    appendFileSync(file, `${text && !text.endsWith('\n') ? '\n' : ''}/${CLAUDE_LOCAL_SETTINGS}\n`);
  } catch {
    return false;
  }
  return ignored(root);
}

/**
 * Writes the folders of hk into `permissions.additionalDirectories` of the local Claude Code settings file, so that Claude Code reads them without a prompt.
 * The paths are different on each machine, so hk never writes them into the shared settings file. Git must ignore the local file: when it does not, hk adds it to `.git/info/exclude`, and when that fails, hk writes nothing.
 * hk keeps the settings of the user and records its own entries, so that a later sync removes the entries that it no longer writes.
 * @param root - The checkout root that Claude Code runs in.
 * @param dirs - The folders to add.
 * @param entries - The permission entries to add by tier, for a checkout that does not get the shared settings file of hk sync.
 * @returns True when hk changed the file.
 */
export function syncClaudeLocal(root: string, dirs: string[], entries: Record<string, string[]> = {}): boolean {
  const path = join(root, CLAUDE_LOCAL_SETTINGS);
  const current = existsSync(path) ? readFileSync(path, 'utf8') : null;
  const add = { ...entries, additionalDirectories: dirs };
  const text = mergePermissions(current, add, readOwned(root)[CLAUDE_LOCAL_SETTINGS] ?? []);
  const ours = Object.values(add).flat();
  if (ours.length) recordOwned(root, { [CLAUDE_LOCAL_SETTINGS]: ours });
  if (text === null || text === current || !ignore(root)) return false;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return true;
}
