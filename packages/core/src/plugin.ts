import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Check } from './check.ts';
import type { Command } from './command-context.ts';

/** A lesson from a worker: a trap in some files and its fix. */
export type Lesson = { paths: string[]; text: string };

/** What one harness gives to hk: subcommands, gate checks, context lines, a store for the lessons of the workers, new messages for the session and a step at the start of a session. */
export type Plugin = {
  commands?: Record<string, Command>;
  checks?: Record<string, Check>;
  context?: (root: string, paths: string[]) => string[];
  learn?: (root: string, lesson: Lesson) => void;
  inbox?: (root: string) => string;
  start?: (root: string) => string[];
};

/** The harnesses that hk loads when harness.json has no plugins list. */
export const DEFAULT_PLUGINS = ['@eskwisit/gate', '@eskwisit/commit', '@eskwisit/superagent', '@eskwisit/notes'];

/**
 * Loads the plugin of each installed harness. A harness that is not installed is skipped.
 * A harness that is installed but does not load gives a warning.
 * @param root - The repo root, where the harnesses are installed.
 * @param names - The package names of the harnesses.
 * @param warn - Receives one line for each harness that is installed but does not load.
 * @returns The plugins that loaded, in the given sequence.
 */
export async function loadPlugins(root: string, names: string[], warn: (line: string) => void = (l) => process.stderr.write(`${l}\n`)): Promise<Plugin[]> {
  const found = await Promise.all(names.map((n) => loadPlugin(root, n, warn)));
  return found.filter((p): p is Plugin => p !== null);
}

const missing = (e: unknown, name: string) => {
  const err = e as { code?: string; message?: string };
  return (err.code === 'MODULE_NOT_FOUND' || err.code === 'ERR_MODULE_NOT_FOUND') && !!err.message?.includes(`'${name}`);
};

function resolve(root: string, spec: string): string {
  try {
    return createRequire(join(root, 'package.json')).resolve(spec);
  } catch (e) {
    if (!missing(e, spec.replace(/\/plugin$/, ''))) throw e;
    return import.meta.resolve(spec);
  }
}

async function loadPlugin(root: string, name: string, warn: (line: string) => void): Promise<Plugin | null> {
  let path: string;
  try {
    path = resolve(root, `${name}/plugin`);
  } catch (e) {
    if (missing(e, name)) return null;
    warn(`hk: ${name} is installed but has no plugin: ${(e as Error).message.split('\n')[0]}. Update it to the version of @eskwisit/core.`);
    return null;
  }
  try {
    const mod = (await import(path.startsWith('file:') ? path : pathToFileURL(path).href)) as { plugin?: Plugin };
    if (mod.plugin) return mod.plugin;
    warn(`hk: ${name} has no plugin export. Update it to the version of @eskwisit/core.`);
  } catch (e) {
    warn(`hk: ${name} did not load: ${(e as Error).message.split('\n')[0]}`);
  }
  return null;
}
