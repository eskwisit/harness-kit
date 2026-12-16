import { addCommand } from './package-manager.ts';

const NOT_FOUND = /Cannot find (?:package|module) '([^']+)'/;

/**
 * Finds the npm package that a module-not-found error is about.
 * @param error - The thrown value.
 * @returns The package name, or null when the error is something else or names a file path.
 */
export function missingPackage(error: unknown): string | null {
  const err = error as { code?: string; message?: string } | null;
  if (err?.code !== 'ERR_MODULE_NOT_FOUND' && err?.code !== 'MODULE_NOT_FOUND') return null;
  const spec = NOT_FOUND.exec(err.message ?? '')?.[1];
  if (!spec || /^([./\\]|node:|[A-Za-z]:)/.test(spec)) return null;
  const parts = spec.split('/');
  return (spec.startsWith('@') ? parts.slice(0, 2) : parts.slice(0, 1)).join('/');
}

/**
 * Makes the line that tells the user to install a package.
 * @param name - The package name.
 * @param from - The folder where the lockfile search starts.
 * @returns The line with the install command of the package manager of the repo.
 */
export function missingPackageMessage(name: string, from: string): string {
  return `hk: package ${name} is not installed. Run: ${addCommand(from, name)}`;
}

/**
 * Makes the line for an unknown command that belongs to a harness package that is not installed.
 * @param command - The command name.
 * @param name - The package that gives the command.
 * @param from - The folder where the lockfile search starts.
 * @returns The line with the package and the install command.
 */
export function missingCommandMessage(command: string, name: string, from: string): string {
  return `hk ${command} comes from ${name}, which is not installed. Run: ${addCommand(from, name)}`;
}
