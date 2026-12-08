import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { detectE2e } from './detect-e2e.ts';
import { DEFAULT_PLUGINS } from './plugin.ts';
import type { RoleOverride } from './roles.ts';

export type Limits = {
  ts: number;
  fn: number;
  html: number;
  scss: number;
  spec: number;
  md: number;
};

export type Profile = {
  name: string;
  root: string;
  workspace: 'nx' | 'angular-cli';
  pm: 'pnpm' | 'npm';
  prefix: string;
  packs: string[];
  designSystem: string[];
  figma: string;
  base: string;
  commands: Record<string, string>;
  commit: { types: string[]; scopes: string[]; sign: boolean; map?: Record<string, string>; order?: string[] };
  limits: Limits;
  ste: { globs: string[]; terms: string[] };
  checks: string[];
  exclude: string[];
  ignore: Record<string, string[]>;
  protected: string[];
  catalogs: Record<string, string[]>;
  models: Record<string, string>;
  roles: Record<string, RoleOverride>;
  vcs: 'git' | 'jj';
  plugins: string[];
};

export const PROFILE_FILE = 'harness.json';

/** The path of the JSON schema of harness.json, from the repo root. */
export const PROFILE_SCHEMA = './node_modules/@eskwisit/core/harness.schema.json';

export const DEFAULT_CHECKS = ['protected', 'bypass', 'comments', 'docs', 'limits', 'notes', 'ste'];

export const DEFAULT_LIMITS: Limits = { ts: 200, fn: 40, html: 80, scss: 120, spec: 300, md: 60 };

export const COMMIT_TYPES = ['build', 'chore', 'ci', 'docs', 'feat', 'fix', 'perf', 'refactor', 'revert', 'style', 'test'];

export const DEFAULT_PROTECTED = [
  'harness.json',
  'AGENTS.md',
  'CLAUDE.md',
  '.claude/**',
  '.pi/**',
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

export function detect(root: string): Profile {
  const pkg = readJson(join(root, 'package.json')) ?? {};
  const nx = existsSync(join(root, 'nx.json'));
  const pm = existsSync(join(root, 'pnpm-lock.yaml')) ? 'pnpm' : 'npm';
  const run = pm === 'pnpm' ? 'pnpm' : 'npx';
  const e2e = detectE2e(root, run, nx);
  return {
    name: String(pkg['name'] ?? 'repo'),
    root,
    workspace: nx ? 'nx' : 'angular-cli',
    pm,
    prefix: detectPrefix(root),
    packs: nx ? ['angular', 'nx'] : ['angular'],
    designSystem: [],
    figma: '',
    base: 'origin/main',
    commands: { ...(nx ? nxCommands(run) : cliCommands(run)), ...(e2e.command ? { e2e: e2e.command } : {}) },
    commit: { types: COMMIT_TYPES, scopes: detectScopes(root), sign: true },
    limits: DEFAULT_LIMITS,
    ste: { globs: ['**/*.md'], terms: [] },
    checks: DEFAULT_CHECKS,
    exclude: [],
    ignore: {},
    protected: DEFAULT_PROTECTED,
    catalogs: {},
    models: {},
    roles: { 'e2e-tester': { write: e2e.write } },
    vcs: 'git',
    plugins: DEFAULT_PLUGINS,
  };
}

function nxCommands(run: string): Record<string, string> {
  const affected = (t: string) => `${run} nx affected -t ${t} --base={base}`;
  return { lint: affected('lint'), test: affected('test'), build: affected('build') };
}

function cliCommands(run: string): Record<string, string> {
  return {
    lint: `${run} ng lint`,
    test: `${run} ng test --watch=false --browsers=ChromeHeadless`,
    build: `${run} ng build`,
  };
}

function detectPrefix(root: string): string {
  const angular = readJson(join(root, 'angular.json'));
  const projects = Object.values((angular?.['projects'] ?? {}) as Record<string, { prefix?: string }>);
  return projects.find((p) => p.prefix)?.prefix ?? 'app';
}

function detectScopes(root: string): string[] {
  const rc = readJson(join(root, '.commitlintrc')) ?? readJson(join(root, '.commitlintrc.json'));
  const rule = (rc?.['rules'] as Record<string, unknown[]> | undefined)?.['scope-enum'];
  return Array.isArray(rule?.[2]) ? (rule[2] as string[]) : [];
}

/**
 * Reads the profile of a repo. Without harness.json, the profile is the detected default.
 * @param root - The repo root.
 * @returns The detected profile, with the values of harness.json on top.
 */
export function load(root: string): Profile {
  const { $schema: _schema, ...file } = readJson(join(root, PROFILE_FILE)) ?? {};
  const base = detect(root);
  return {
    ...base,
    ...file,
    root,
    commit: { ...base.commit, ...(file['commit'] as object) },
    limits: { ...base.limits, ...(file['limits'] as object) },
    ste: { ...base.ste, ...(file['ste'] as object) },
    roles: { ...base.roles, ...(file['roles'] as object) },
    commands: (file['commands'] as Record<string, string> | undefined) ?? base.commands,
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
