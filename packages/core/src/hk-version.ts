import { readFileSync } from 'node:fs';

/**
 * Gives the version of the installed hk core package.
 * @returns The version text from the package.json of the package.
 */
export function hkVersion(): string {
  const file = new URL('../package.json', import.meta.url);
  return (JSON.parse(readFileSync(file, 'utf8')) as { version: string }).version;
}
