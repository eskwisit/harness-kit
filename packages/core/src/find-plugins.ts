import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BUILTIN_PLUGINS } from './builtin-plugins.ts';
import { dependencies } from './depends-on.ts';
import { DEFAULT_PLUGINS } from './plugin.ts';

const marked = (root: string, name: string): boolean => {
  const file = join(root, 'node_modules', name, 'package.json');
  if (!existsSync(file)) return false;
  const pkg = JSON.parse(readFileSync(file, 'utf8')) as { hk?: { plugin?: unknown } };
  return pkg.hk?.plugin === true;
};

/**
 * Finds the plugins of a repo: the default harnesses, the built-in plugins that detect their stack
 * and each dependency whose package.json has `"hk": { "plugin": true }`.
 * @param root - The repo root.
 * @returns The plugin names, each one time, in that sequence.
 */
export function findPlugins(root: string): string[] {
  const builtins = Object.values(BUILTIN_PLUGINS).filter((p) => p.detect?.(root)).map((p) => p.id!);
  const deps = dependencies(root).filter((name) => marked(root, name));
  return [...new Set([...DEFAULT_PLUGINS, ...builtins, ...deps])];
}

/**
 * Adds the plugins of harness.json to the found plugins. A name that starts with `!` removes that plugin.
 * @param found - The found plugin names.
 * @param listed - The names in harness.json.
 * @returns The plugin names, each one time.
 */
export function mergePlugins(found: string[], listed: string[]): string[] {
  const drop = new Set(listed.filter((n) => n.startsWith('!')).map((n) => n.slice(1)));
  return [...new Set([...found, ...listed.filter((n) => !n.startsWith('!'))])].filter((n) => !drop.has(n));
}
