import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Tells if a repo depends on a package, from its root package.json.
 * @param root - The repo root.
 * @param name - The package name.
 * @returns True when the package is in the dependencies or the dev dependencies.
 */
export function dependsOn(root: string, name: string): boolean {
  return dependencies(root).includes(name);
}

/**
 * Gives the names of the dependencies and the dev dependencies of a repo, from its root package.json.
 * @param root - The repo root.
 * @returns The package names. Empty when the repo has no package.json.
 */
export function dependencies(root: string): string[] {
  const file = join(root, 'package.json');
  if (!existsSync(file)) return [];
  const pkg = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Record<string, string> | undefined>;
  return [...Object.keys(pkg['dependencies'] ?? {}), ...Object.keys(pkg['devDependencies'] ?? {})];
}
