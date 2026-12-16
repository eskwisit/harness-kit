import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { git, hashFiles, resolveBase, snapshot } from './git.ts';

/** The dirty files of a worktree when a role started: each path with its content hash, or null when the file is deleted. */
export type Baseline = { base: string; at: string; files: Record<string, string | null> };

/** How long a baseline stays valid, in milliseconds. */
export const BASELINE_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Gives the key of a baseline, so that parallel subagents do not share one file.
 * @param role - The role id.
 * @returns The role id, with the HK_AGENT_ID value in front when the env sets it.
 */
export function baselineKey(role: string): string {
  const id = (process.env['HK_AGENT_ID'] ?? '').replace(/[^\w.-]/g, '');
  return id ? `${id}-${role}` : role;
}

/**
 * Gives the path of the baseline file of a key, under the git dir of the worktree, so that each worktree has its own baseline.
 * @param root - The repo root.
 * @param key - The baseline key.
 * @returns The absolute path of the file.
 */
export function baselineFile(root: string, key: string): string {
  return join(git(root, ['rev-parse', '--path-format=absolute', '--git-dir']), 'hk', 'baselines', `${key}.json`);
}

/**
 * Gives the content hashes of the changed files of a worktree against a base.
 * @param root - The repo root.
 * @param base - The base ref.
 * @returns A map from each changed path to its hash, or null for a deleted file.
 */
export function dirtyHashes(root: string, base: string): Record<string, string | null> {
  const files: Record<string, string | null> = {};
  const changes = snapshot(root, base).changes;
  const hashes = hashFiles(root, changes.map((c) => c.path));
  for (const c of changes) files[c.path] = hashes.get(c.path) ?? null;
  return files;
}

/**
 * Records the dirty files of the worktree as the baseline of a role. A new record for the same key replaces the old one.
 * @param root - The repo root.
 * @param base - The base ref.
 * @param role - The role id.
 * @returns The path of the baseline file.
 */
export function recordBaseline(root: string, base: string, role: string): string {
  const file = baselineFile(root, baselineKey(role));
  mkdirSync(dirname(file), { recursive: true });
  const baseline: Baseline = { base: resolveBase(root, base), at: new Date().toISOString(), files: dirtyHashes(root, base) };
  writeFileSync(file, JSON.stringify(baseline));
  return file;
}

/**
 * Records the baseline of a role, and ignores each error, so that `hk context` does not fail without git.
 * @param root - The repo root.
 * @param base - The base ref of the profile.
 * @param role - The role id.
 */
export function saveBaseline(root: string, base: string, role: string): void {
  try {
    recordBaseline(root, resolveBase(root, base), role);
  } catch {
    return;
  }
}

/**
 * Reads the baseline of a role.
 * @param root - The repo root.
 * @param role - The role id.
 * @param base - The base ref that the gate uses.
 * @returns The baseline, or null when none exists, it is older than 24 hours, or it has another base.
 */
export function readBaseline(root: string, role: string, base: string): Baseline | null {
  const file = baselineFile(root, baselineKey(role));
  if (!existsSync(file)) return null;
  try {
    const b = JSON.parse(readFileSync(file, 'utf8')) as Baseline;
    return Date.now() - Date.parse(b.at) > BASELINE_TTL_MS || b.base !== resolveBase(root, base) ? null : b;
  } catch {
    return null;
  }
}

/**
 * Splits the changed paths into the ones that still match the baseline and the ones that changed after it.
 * @param baseline - The recorded baseline.
 * @param current - The current hashes of the changed files.
 * @returns The paths to skip and the paths to check.
 */
export function splitByBaseline(baseline: Baseline, current: Record<string, string | null>): { skipped: string[]; checked: string[] } {
  const skipped: string[] = [];
  const checked: string[] = [];
  for (const [path, hash] of Object.entries(current)) (path in baseline.files && baseline.files[path] === hash ? skipped : checked).push(path);
  return { skipped, checked };
}
