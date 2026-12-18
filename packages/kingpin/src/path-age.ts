import { lstatSync, readdirSync, rmSync } from 'node:fs';

/**
 * Gives the time since the last change of a file or folder. It does not follow a link.
 * @param path - The file or folder.
 * @param now - The time now, in milliseconds.
 * @returns The age in milliseconds, or undefined when the path is missing.
 */
export function pathAge(path: string, now: number): number | undefined {
  try {
    return now - lstatSync(path).mtimeMs;
  } catch {
    return undefined;
  }
}

/**
 * Removes files and folders. It does not follow a link and never fails.
 * @param paths - The files and folders.
 * @returns The paths that it removed.
 */
export function removePaths(paths: string[]): string[] {
  return paths.filter((path) => {
    try {
      if (pathAge(path, 0) === undefined) return false;
      rmSync(path, { recursive: true, force: true });
      return true;
    } catch {
      return false;
    }
  });
}

/**
 * Gives the names in a folder.
 * @param dir - The folder.
 * @returns The names, or none when the folder is missing.
 */
export function dirEntries(dir: string): string[] {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}
