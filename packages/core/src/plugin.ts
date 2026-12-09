import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Check } from './check.ts';
import type { Command } from './command-context.ts';

/** A lesson from a worker: a trap in some files and its fix. */
export type Lesson = { paths: string[]; text: string };

/** What one harness gives to hk: subcommands, gate checks, context lines, a store for the lessons of the workers and new messages for the session. */
export type Plugin = {
  commands?: Record<string, Command>;
  checks?: Record<string, Check>;
  context?: (root: string, paths: string[]) => string[];
  learn?: (root: string, lesson: Lesson) => void;
  inbox?: (root: string) => string;
};

/** The harnesses that hk loads when harness.json has no plugins list. */
export const DEFAULT_PLUGINS = ['@eskwisit/gate', '@eskwisit/commit', '@eskwisit/superagent', '@eskwisit/notes'];

/**
 * Loads the plugin of each installed harness. A harness that is not installed is skipped.
 * @param root - The repo root, where the harnesses are installed.
 * @param names - The package names of the harnesses.
 * @returns The plugins that loaded, in the given sequence.
 */
export async function loadPlugins(root: string, names: string[]): Promise<Plugin[]> {
  const found = await Promise.all(names.map((n) => loadPlugin(root, n)));
  return found.filter((p): p is Plugin => p !== null);
}

async function loadPlugin(root: string, name: string): Promise<Plugin | null> {
  const spec = `${name}/plugin`;
  try {
    const path = createRequire(join(root, 'package.json')).resolve(spec);
    return ((await import(pathToFileURL(path).href)) as { plugin: Plugin }).plugin;
  } catch {
    try {
      return ((await import(spec)) as { plugin: Plugin }).plugin;
    } catch {
      return null;
    }
  }
}
