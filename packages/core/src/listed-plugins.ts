import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROFILE_FILE } from './profile.ts';

/**
 * Reads the plugin names that the user listed in the profile file.
 * @param root - The repo root.
 * @returns The listed names without the ones that start with `!`. An empty list when the file is missing or not valid.
 */
export function listedPlugins(root: string): string[] {
  const file = join(root, PROFILE_FILE);
  if (!existsSync(file)) return [];
  try {
    const plugins = (JSON.parse(readFileSync(file, 'utf8')) as { plugins?: unknown }).plugins;
    return Array.isArray(plugins) ? plugins.filter((n): n is string => typeof n === 'string' && !n.startsWith('!')) : [];
  } catch {
    return [];
  }
}
