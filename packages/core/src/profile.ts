import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { commitlintRules } from './commitlint-rules.ts';
import { detectE2e } from './detect-e2e.ts';
import { detectStack } from './detect-stack.ts';
import { detectTools } from './detect-tools.ts';
import { defaultBase } from './git.ts';
import { nodeCommands } from './node-commands.ts';
import { findPlugins, mergePlugins } from './find-plugins.ts';
import { DEFAULT_PLUGINS } from './plugin.ts';
import type { RoleOverride } from './roles.ts';
import { DEFAULT_THINKING, type Thinking } from './thinking.ts';
import { DEFAULT_AGENTS, mergeAgentSettings, type AgentSettings } from './agent-settings.ts';
import type { UserSettings } from './user-settings.ts';

export type Limits = {
  ts: number;
  fn: number;
  html: number;
  scss: number;
  spec: number;
  md: number;
  llm: number;
};

export type Profile = {
  name: string;
  root: string;
  workspace: 'nx' | 'angular-cli' | 'node' | 'python' | 'go' | 'rust' | 'maven' | 'gradle' | 'dotnet' | 'ruby' | 'php' | 'cpp' | 'make';
  pm: 'pnpm' | 'npm' | 'yarn' | 'bun';
  prefix: string;
  tools: string[];
  uiLibraries: string[];
  design: string[];
  base: string;
  commands: Record<string, string>;
  commit: { types: string[]; scopes: string[]; sign: boolean; headerMax?: number; map?: Record<string, string>; order?: string[] };
  limits: Limits;
  ste: { globs: string[]; terms: string[] };
  checks: string[];
  exclude: string[];
  ignore: Record<string, string[]>;
  protected: string[];
  catalogs: Record<string, string[]>;
  models: Record<string, string | string[]>;
  thinking: Thinking;
  roles: Record<string, RoleOverride>;
  plugins: string[];
  worktrees: { exclude: string[]; cleanup: boolean; sessions: boolean };
  run: RunDefaults;
  agents: AgentSettings;
  mcp: boolean;
};

/** The defaults of hk run: the tickets in one wave, the retries after a failed gate, and the time limit of a worker in minutes. */
export type RunDefaults = { parallel: number; retries: number; timeout: number };

/** The defaults of hk run when harness.json does not set them. */
export const DEFAULT_RUN: RunDefaults = { parallel: 4, retries: 1, timeout: 60 };

export const PROFILE_FILE = 'harness.json';

/** The path of the JSON schema of harness.json, from the repo root. */
export const PROFILE_SCHEMA = './node_modules/@eskwisit/core/harness.schema.json';

export const DEFAULT_CHECKS = ['protected', 'bypass', 'comments', 'docs', 'limits', 'notes', 'ste'];

export const DEFAULT_LIMITS: Limits = { ts: 200, fn: 40, html: 80, scss: 120, spec: 300, md: 60, llm: 40 };

/** The models that hk uses when harness.json does not set them: none. The agent finds its models at the start of a session and hk writes them to harness.json. */
export const DEFAULT_MODELS: Record<string, string | string[]> = {};

export const COMMIT_TYPES = ['build', 'chore', 'ci', 'docs', 'feat', 'fix', 'perf', 'refactor', 'revert', 'style', 'test'];

export const DEFAULT_PROTECTED = [
  'harness.json',
  'AGENTS.md',
  'CLAUDE.md',
  '.claude/**',
  '.pi/**',
  '.codex/**',
  '.cursor/hooks.json',
  '.cursor/cli.json',
  '.agents/hooks.json',
  '.agents/agents/**',
  'eslint.config.*',
  '**/eslint.config.*',
  '.stylelintrc*',
  '.commitlintrc*',
  '.prettierrc*',
  'tsconfig*.json',
  '.husky/**',
  'lefthook.yml',
];

const readJson = (file: string): Record<string, unknown> | null =>
  existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>) : null;

/**
 * Finds the profile of a repo from its files: the workspace, the package manager, the tools, the UI libraries, the plugins and the commands.
 * @param root - The repo root.
 * @returns The detected profile.
 */
export function detect(root: string): Profile {
  const pkg = readJson(join(root, 'package.json'));
  const nx = existsSync(join(root, 'nx.json'));
  const found = detectTools(root);
  const stacks = detectStack(root);
  const other = !pkg && !nx ? stacks[0] : undefined;
  const workspace = nx ? 'nx' : existsSync(join(root, 'angular.json')) ? 'angular-cli' : ((other?.id ?? 'node') as Profile['workspace']);
  const pm = detectPm(root);
  const e2e = detectE2e(root, pm === 'npm' ? 'npx' : pm, nx);
  const scripts = (pkg?.['scripts'] ?? {}) as Record<string, string>;
  const commands = other ? other.commands : nodeCommands({ root, workspace, pm, scripts, deps: found.deps });
  return {
    name: String(pkg?.['name'] ?? basename(root)),
    root,
    workspace,
    pm,
    prefix: detectPrefix(root),
    tools: [...found.tools, ...stacks.map((s) => s.name)],
    uiLibraries: found.uiLibraries,
    design: [],
    base: existsSync(root) ? defaultBase(root) : 'origin/main',
    commands: { ...commands, ...(e2e.command ? { e2e: e2e.command } : {}) },
    commit: detectCommit(root),
    limits: DEFAULT_LIMITS,
    ste: { globs: ['**/*.md'], terms: [] },
    checks: DEFAULT_CHECKS,
    exclude: [],
    ignore: {},
    protected: DEFAULT_PROTECTED,
    catalogs: {},
    models: DEFAULT_MODELS,
    thinking: DEFAULT_THINKING,
    roles: { 'e2e-tester': { write: e2e.write } },
    plugins: existsSync(root) ? findPlugins(root) : DEFAULT_PLUGINS,
    worktrees: { exclude: [], cleanup: true, sessions: true },
    run: DEFAULT_RUN,
    agents: DEFAULT_AGENTS,
    mcp: true,
  };
}

const LOCKS: [string, Profile['pm']][] = [['pnpm-lock.yaml', 'pnpm'], ['yarn.lock', 'yarn'], ['bun.lock', 'bun'], ['bun.lockb', 'bun']];

function detectPm(root: string): Profile['pm'] {
  return LOCKS.find(([file]) => existsSync(join(root, file)))?.[1] ?? 'npm';
}

function detectPrefix(root: string): string {
  const angular = readJson(join(root, 'angular.json'));
  const projects = Object.values((angular?.['projects'] ?? {}) as Record<string, { prefix?: string }>);
  return projects.find((p) => p.prefix)?.prefix ?? '';
}

function detectCommit(root: string): Profile['commit'] {
  const rules = commitlintRules(root);
  return { types: rules.types ?? COMMIT_TYPES, scopes: rules.scopes ?? [], sign: true, ...(rules.headerMax ? { headerMax: rules.headerMax } : {}) };
}

/**
 * Reads the profile of a repo. Without harness.json, the profile is the detected default.
 * The plugins of harness.json add to the found plugins. The settings of the user go between the defaults and harness.json.
 * @param root - The repo root.
 * @param user - The settings of the user. By default none, so the files that hk writes into the repo stay the same for each user.
 * @returns The detected profile, with the settings of the user and the values of harness.json on top.
 */
export function load(root: string, user: UserSettings = {}): Profile {
  const { $schema: _schema, plugins, ...file } = readJson(join(root, PROFILE_FILE)) ?? {};
  const base = detect(root);
  return {
    ...base,
    ...file,
    root,
    commit: { ...base.commit, ...(file['commit'] as object) },
    limits: { ...base.limits, ...(file['limits'] as object) },
    ste: { ...base.ste, ...(file['ste'] as object) },
    roles: { ...base.roles, ...(file['roles'] as object) },
    models: { ...base.models, ...(file['models'] as object) },
    thinking: { ...base.thinking, ...(file['thinking'] as object) },
    worktrees: { ...base.worktrees, ...user.worktrees, ...(file['worktrees'] as object) },
    run: { ...base.run, ...user.run, ...(file['run'] as object) },
    protected: [...new Set([...base.protected, ...((file['protected'] as string[] | undefined) ?? [])])],
    agents: mergeAgentSettings(file['agents'] as Partial<AgentSettings> | undefined, mergeAgentSettings(user.agents)),
    commands: (file['commands'] as Record<string, string> | undefined) ?? base.commands,
    plugins: mergePlugins(base.plugins, (plugins as string[] | undefined) ?? []),
  } as Profile;
}

/**
 * Writes a profile as the text of harness.json, with a link to the JSON schema.
 * @param p - The profile.
 * @returns The JSON text.
 */
export function serialize(p: Profile): string {
  const { root: _root, ...rest } = p;
  return `${JSON.stringify({ $schema: PROFILE_SCHEMA, ...rest }, null, 2)}\n`;
}
