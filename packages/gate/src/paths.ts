import { existsSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, matchesGlob, relative } from 'node:path';
import type { Profile } from '@eskwisit/core';

/**
 * Gives the files that a tool call names: `file_path`, `notebook_path` and the `file_paths` list.
 * @param toolInput - The tool input of the hook data.
 * @returns The paths, as the tool gives them.
 */
export const filePaths = (toolInput: Record<string, unknown> | undefined): string[] =>
  [toolInput?.['file_path'] ?? toolInput?.['notebook_path'], ...[toolInput?.['file_paths'] ?? []].flat()].filter(Boolean).map(String);

function real(path: string): string {
  if (existsSync(path)) return realpathSync(path);
  const parent = dirname(path);
  return parent === path ? path : join(real(parent), basename(path));
}

/**
 * Gives the path of a file relative to the repo root.
 * @param root - The repo root.
 * @param file - The path, absolute or relative to the root.
 * @returns The relative path, or null when the file is not in the repo.
 */
export function relPath(root: string, file: string): string | null {
  if (!file) return null;
  const rel = relative(real(root), real(isAbsolute(file) ? file : join(root, file)));
  return rel.startsWith('..') ? null : rel;
}

/**
 * Tells if a file of the repo is protected.
 * @param profile - The repo profile.
 * @param rel - The path, relative to the repo root.
 * @returns True when a protected glob matches the path.
 */
export const isProtected = (profile: Profile, rel: string): boolean => profile.protected.some((g) => matchesGlob(rel, g));
