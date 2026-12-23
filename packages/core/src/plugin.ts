import { createRequire } from 'node:module';
import { join } from 'node:path';
import { BUILTIN_PLUGINS } from './builtin-plugins.ts';
import { missingPackage } from './missing-package.ts';
import { addCommand } from './package-manager.ts';
import type { Check } from './check.ts';
import type { Command } from './command-context.ts';
import type { Pins } from './pin-profile.ts';
import type { Profile } from './profile.ts';
import type { Role } from './roles.ts';
import { forVersions, type Rule } from './rules.ts';
import type { SessionHooks } from './session.ts';
import type { Upstream } from './upstream.ts';

/** A lesson from a worker: a trap in some files and its fix. */
export type Lesson = { paths: string[]; text: string; sig?: string };

/** The agent programs that hk writes subagents for. */
export type AgentHost = 'claude' | 'pi' | 'pi-desktop';

/** What one harness gives to hk: an id, a stack test, agent rules, roles, subcommands, gate checks, context lines, a store for the lessons of the workers, a recall of the gotchas of a gate error signature, new messages for the session, a step at the start of a session, the worktree of an agent session, the models of a role, the models and the thinking level that the agent can use, and the upstream best practices of the library. */
export type Plugin = {
  id?: string;
  detect?: (root: string) => boolean;
  rules?: Rule[];
  roles?: Role[];
  commands?: Record<string, Command>;
  checks?: Record<string, Check>;
  context?: (root: string, paths: string[]) => string[];
  learn?: (root: string, lesson: Lesson) => void;
  recall?: (root: string, lesson: { paths: string[]; sig: string }) => string[];
  inbox?: (root: string) => string;
  start?: (root: string) => string[];
  session?: SessionHooks;
  models?: (profile: Profile, role: Role, host: AgentHost) => string[];
  discover?: (root: string) => Pins;
  upstream?: Upstream;
};

/** The harnesses that hk always tries to load. */
export const DEFAULT_PLUGINS = ['@eskwisit/gate', '@eskwisit/commit', '@eskwisit/kingpin', '@eskwisit/notes'];

type Warn = (line: string) => void;

const stderr: Warn = (l) => process.stderr.write(`${l}\n`);
const cache = new Map<string, Plugin | null>();
const WARNED = Symbol.for('hk.plugin.warned');
const warned = ((globalThis as Record<symbol, unknown>)[WARNED] ??= new Set<string>()) as Set<string>;

const once = (root: string | undefined, warn: Warn): Warn => (line) => {
  const key = `${root ?? ''}\0${line}`;
  if (warned.has(key)) return;
  warned.add(key);
  warn(line);
};

/**
 * Makes the line for a plugin that the profile lists but that is not installed.
 * @param root - The repo root, where the lockfile search starts.
 * @param name - The package name.
 * @returns The warning line with the install command.
 */
export function notInstalledWarning(root: string, name: string): string {
  return `hk: ${name} is listed in plugins of the profile but is not installed. Run: ${addCommand(root, name)}`;
}
const local = createRequire(import.meta.url);

/**
 * Gives the plugin of each name: a built-in plugin by id, or the `plugin` export of an installed package.
 * A package that is not installed is skipped. A package that is installed but does not load gives a warning.
 * @param root - The repo root, where the packages are installed. Without it, only the built-in plugins.
 * @param names - The built-in plugin ids and the package names.
 * @param warn - Receives one line for each package that is installed but does not load, and for each listed package that is not installed. Each line comes one time.
 * @param listed - The names that the user listed in the profile. A listed package that is not installed gives a warning.
 * @returns The plugins that loaded, in the given sequence.
 */
export function resolvePlugins(root: string | undefined, names: string[], warn: Warn = stderr, listed: string[] = []): Plugin[] {
  const warnOnce = once(root, warn);
  return names.map((n) => resolvePlugin(root, n, warnOnce, listed.includes(n))).filter((p): p is Plugin => p !== null);
}

/**
 * Loads the plugin of each name, as {@link resolvePlugins} does.
 * @param root - The repo root, where the packages are installed.
 * @param names - The built-in plugin ids and the package names.
 * @param warn - Receives one line for each package that is installed but does not load, and for each listed package that is not installed.
 * @param listed - The names that the user listed in the profile.
 * @returns The plugins that loaded, in the given sequence.
 */
export async function loadPlugins(root: string, names: string[], warn: Warn = stderr, listed: string[] = []): Promise<Plugin[]> {
  return resolvePlugins(root, names, warn, listed);
}

/**
 * Gives the rules of the plugins of a profile.
 * @param source - The repo root and the plugin names.
 * @returns The rules, in plugin sequence. With a root, only the rules that fit the installed package versions.
 */
export function pluginRules(source: { root?: string; plugins?: string[] }): Rule[] {
  const rules = resolvePlugins(source.root, source.plugins ?? []).flatMap((p) => p.rules ?? []);
  return source.root ? forVersions(rules, source.root) : rules;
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

function resolvePlugin(root: string | undefined, name: string, warn: Warn, listed: boolean): Plugin | null {
  const builtin = BUILTIN_PLUGINS[name];
  if (builtin) return builtin;
  if (!root) return null;
  const key = `${root}\0${name}`;
  if (!cache.has(key)) cache.set(key, requirePlugin(root, name, warn));
  const found = cache.get(key) ?? null;
  if (!found && listed && !isInstalled(root, name)) warn(notInstalledWarning(root, name));
  return found;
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

function isInstalled(root: string, name: string): boolean {
  try {
    createRequire(join(root, 'package.json')).resolve(`${name}/package.json`);
    return true;
  } catch (e) {
    return (e as { code?: string }).code === 'ERR_PACKAGE_PATH_NOT_EXPORTED';
  }
}

function loadFailure(name: string, root: string, e: unknown): string {
  const first = (e as Error).message.split('\n')[0];
  const dep = missingPackage(e);
  if (!dep) return `hk: ${name} did not load: ${first}`;
  return `hk: ${name} did not load: package ${dep} is not installed. Run: ${addCommand(root, dep)}`;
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
    warn(loadFailure(name, root, e));
  }
  return null;
}
