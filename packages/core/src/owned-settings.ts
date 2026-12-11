import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { git } from './git.ts';

/** The settings entries that hk wrote, by settings file relative to the repo root. */
export type OwnedSettings = Record<string, string[]>;

function ownedFile(root: string): string | null {
  try {
    return join(git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']), 'hk', 'owned-settings.json');
  } catch {
    return null;
  }
}

/**
 * Reads the settings entries that hk wrote in the agent settings files. All the worktrees of a repo share them.
 * @param root - A worktree root.
 * @returns The entries by file. No entry when the repo has no git folder or no record.
 */
export function readOwned(root: string): OwnedSettings {
  const file = ownedFile(root);
  if (!file || !existsSync(file)) return {};
  try {
    const value: unknown = JSON.parse(readFileSync(file, 'utf8'));
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as OwnedSettings) : {};
  } catch {
    return {};
  }
}

/**
 * Adds settings entries to the record of the entries that hk wrote. The old entries stay, so a later sync can remove them.
 * @param root - A worktree root.
 * @param add - The new entries by file.
 */
export function recordOwned(root: string, add: OwnedSettings): void {
  const file = ownedFile(root);
  if (!file) return;
  const old = readOwned(root);
  const next = { ...old };
  for (const [rel, entries] of Object.entries(add)) next[rel] = [...new Set([...(old[rel] ?? []), ...entries])].sort();
  if (JSON.stringify(next) === JSON.stringify(old)) return;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
}
