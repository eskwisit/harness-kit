import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** The package managers that hk can name in an install command. */
export type PackageManager = 'pnpm' | 'npm' | 'yarn' | 'bun';

const LOCKFILES: [string, PackageManager][] = [
  ['pnpm-lock.yaml', 'pnpm'],
  ['yarn.lock', 'yarn'],
  ['bun.lock', 'bun'],
  ['bun.lockb', 'bun'],
  ['package-lock.json', 'npm'],
];

/**
 * Detects the package manager of a folder from the first lockfile that it or a parent folder has.
 * In each folder the order is pnpm-lock.yaml, yarn.lock, bun.lock, bun.lockb, package-lock.json. The shell hook wrapper uses the same order.
 * @param dir - The folder where the search starts.
 * @returns The package manager. npm when no lockfile exists.
 */
export function packageManager(dir: string): PackageManager {
  let current = dir;
  for (;;) {
    const found = LOCKFILES.find(([file]) => existsSync(join(current, file)));
    if (found) return found[1];
    const parent = dirname(current);
    if (parent === current) return 'npm';
    current = parent;
  }
}

/**
 * Gives the command that installs all dependencies of a Node project.
 * @param dir - The project folder.
 * @returns The command: pnpm install, yarn install, bun install or npm install.
 */
export function installCommand(dir: string): string {
  return `${packageManager(dir)} install`;
}

/**
 * Gives the command that adds one package as a development dependency.
 * @param dir - The project folder.
 * @param name - The package name.
 * @returns The command line, such as `pnpm add -D name`.
 */
export function addCommand(dir: string, name: string): string {
  const manager = packageManager(dir);
  if (manager === 'npm') return `npm install -D ${name}`;
  return `${manager} add ${manager === 'bun' ? '-d' : '-D'} ${name}`;
}
