import { createRequire } from 'node:module';
import { join } from 'node:path';
import { BUILTIN_PLUGINS } from './builtin-plugins.ts';
import type { Check } from './check.ts';
import type { Command } from './command-context.ts';
import type { Profile } from './profile.ts';
import type { Role } from './roles.ts';
import type { Rule } from './rules.ts';

/** A lesson from a worker: a trap in some files and its fix. */
export type Lesson = { paths: string[]; text: string };

/** The agent programs that hk writes subagents for. */
export type AgentHost = 'claude' | 'pi';

/** What one harness gives to hk: an id, a stack test, agent rules, roles, subcommands, gate checks, context lines, a store for the lessons of the workers, new messages for the session, a step at the start of a session and the models of a role. */
export type Plugin = {
  id?: string;
  detect?: (root: string) => boolean;
  rules?: Rule[];
  roles?: Role[];
  commands?: Record<string, Command>;
  checks?: Record<string, Check>;
  context?: (root: string, paths: string[]) => string[];
  learn?: (root: string, lesson: Lesson) => void;
  inbox?: (root: string) => string;
  start?: (root: string) => string[];
  models?: (profile: Profile, role: Role, host: AgentHost) => string[];
};

/** The harnesses that hk always tries to load. */
export const DEFAULT_PLUGINS = ['@eskwisit/gate', '@eskwisit/commit', '@eskwisit/kingpin', '@eskwisit/notes'];

type Warn = (line: string) => void;

const stderr: Warn = (l) => process.stderr.write(`${l}\n`);
const cache = new Map<string, Plugin | null>();
const local = createRequire(import.meta.url);

/**
 * Gives the plugin of each name: a built-in plugin by id, or the `plugin` export of an installed package.
 * A package that is not installed is skipped. A package that is installed but does not load gives a warning.
 * @param root - The repo root, where the packages are installed. Without it, only the built-in plugins.
 * @param names - The built-in plugin ids and the package names.
 * @param warn - Receives one line for each package that is installed but does not load.
 * @returns The plugins that loaded, in the given sequence.
 */
export function resolvePlugins(root: string | undefined, names: string[], warn: Warn = stderr): Plugin[] {
  return names.map((n) => resolvePlugin(root, n, warn)).filter((p): p is Plugin => p !== null);
}

/**
 * Loads the plugin of each name, as {@link resolvePlugins} does.
 * @param root - The repo root, where the packages are installed.
 * @param names - The built-in plugin ids and the package names.
 * @param warn - Receives one line for each package that is installed but does not load.
 * @returns The plugins that loaded, in the given sequence.
 */
export async function loadPlugins(root: string, names: string[], warn: Warn = stderr): Promise<Plugin[]> {
  return resolvePlugins(root, names, warn);
}

/**
 * Gives the rules of the plugins of a profile.
 * @param source - The repo root and the plugin names.
 * @returns The rules, in plugin sequence.
 */
export function pluginRules(source: { root?: string; plugins?: string[] }): Rule[] {
  return resolvePlugins(source.root, source.plugins ?? []).flatMap((p) => p.rules ?? []);
}

/**
 * Gives the roles of the plugins of a profile.
 * @param source - The repo root and the plugin names.
 * @returns The roles, in plugin sequence.
 */
export function pluginRoles(source: { root?: string; plugins?: string[] }): Role[] {
  return resolvePlugins(source.root, source.plugins ?? []).flatMap((p) => p.roles ?? []);
}

/**
 * Gives the models of a role from the first plugin that selects models, best first.
 * @param profile - The repo profile.
 * @param role - The role.
 * @param host - The agent program.
 * @returns The `provider/id` of each model. An empty list lets the agent program use its own default model.
 */
export function pluginModels(profile: Profile, role: Role, host: AgentHost): string[] {
  for (const p of resolvePlugins(profile.root, profile.plugins)) {
    const found = p.models?.(profile, role, host) ?? [];
    if (found.length) return found;
  }
  return [];
}

function resolvePlugin(root: string | undefined, name: string, warn: Warn): Plugin | null {
  const builtin = BUILTIN_PLUGINS[name];
  if (builtin) return builtin;
  if (!root) return null;
  const key = `${root}\0${name}`;
  if (!cache.has(key)) cache.set(key, requirePlugin(root, name, warn));
  return cache.get(key) ?? null;
}

const missing = (e: unknown, name: string) => {
  const err = e as { code?: string; message?: string };
  return (err.code === 'MODULE_NOT_FOUND' || err.code === 'ERR_MODULE_NOT_FOUND') && !!err.message?.includes(`'${name}`);
};

function resolve(root: string, spec: string, name: string): string {
  try {
    return createRequire(join(root, 'package.json')).resolve(spec);
  } catch (e) {
    if (!missing(e, name)) throw e;
    return local.resolve(spec);
  }
}

function requirePlugin(root: string, name: string, warn: Warn): Plugin | null {
  let path: string;
  try {
    path = resolve(root, `${name}/plugin`, name);
  } catch (e) {
    if (missing(e, name)) return null;
    warn(`hk: ${name} is installed but has no plugin: ${(e as Error).message.split('\n')[0]}. Update it to the version of @eskwisit/core.`);
    return null;
  }
  try {
    const mod = local(path) as { plugin?: Plugin };
    if (mod.plugin) return mod.plugin;
    warn(`hk: ${name} has no plugin export. Update it to the version of @eskwisit/core.`);
  } catch (e) {
    warn(`hk: ${name} did not load: ${(e as Error).message.split('\n')[0]}`);
  }
  return null;
}
