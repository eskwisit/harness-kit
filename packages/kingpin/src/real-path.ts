import { existsSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';

/**
 * Resolves the links of a path. The part of the path that does not exist stays as it is.
 * @param path An absolute path.
 * @returns The real path.
 */
export function real(path: string): string {
  if (existsSync(path)) return realpathSync(path);
  const parent = dirname(path);
  return parent === path ? path : join(real(parent), basename(path));
}

/**
 * Tells if a path is a folder or something in it.
 * @param dir The folder.
 * @param path The path.
 * @returns True when the path is the folder or is in it.
 */
export function inside(dir: string, path: string): boolean {
  const rel = relative(dir, path);
  return rel === '' || (rel !== '..' && !rel.startsWith('../') && !isAbsolute(rel));
}
