import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const CONFIG = /^(\.commitlintrc(\.(json|ya?ml|[cm]?[jt]s))?|commitlint\.config\.[cm]?[jt]s)$/;

/** The commit limits that the commitlint config of a repo sets. A field is absent when the config does not set it. */
export type CommitRules = { types?: string[]; scopes?: string[]; headerMax?: number };

const TIMEOUT_MS = 10_000;

type Rule = [number, string, unknown?];

/**
 * Tells if a repo has a commitlint config.
 * @param root - The repo root.
 * @returns True for a commitlint config file or a commitlint key in package.json.
 */
export function hasCommitlint(root: string): boolean {
  if (existsSync(root) && readdirSync(root).some((f) => CONFIG.test(f))) return true;
  const pkg = join(root, 'package.json');
  return existsSync(pkg) && 'commitlint' in (JSON.parse(readFileSync(pkg, 'utf8')) as object);
}

function printed(root: string): Record<string, Rule> | null {
  const bin = join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'commitlint.cmd' : 'commitlint');
  if (!existsSync(bin)) return null;
  try {
    const out = execFileSync(bin, ['--cwd', root, '--print-config', 'json'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: TIMEOUT_MS, killSignal: 'SIGKILL' });
    return (JSON.parse(out) as { rules?: Record<string, Rule> }).rules ?? null;
  } catch {
    return null;
  }
}

function parsed(root: string): Record<string, Rule> | null {
  for (const name of ['.commitlintrc', '.commitlintrc.json']) {
    const file = join(root, name);
    if (existsSync(file)) return (JSON.parse(readFileSync(file, 'utf8')) as { rules?: Record<string, Rule> }).rules ?? null;
  }
  return null;
}

function list(rule: Rule | undefined): string[] | undefined {
  return rule && rule[0] > 0 && rule[1] === 'always' && Array.isArray(rule[2]) ? (rule[2] as string[]) : undefined;
}

function readRules(root: string): Record<string, Rule> | null {
  try {
    return hasCommitlint(root) ? (printed(root) ?? parsed(root)) : null;
  } catch {
    return null;
  }
}

const cache = new Map<string, CommitRules>();

/**
 * Reads the type, scope and header limits of the commitlint config of a repo.
 * It runs `commitlint --print-config` of the repo for the rules with their extends. Without that binary, or when it fails or passes the time limit of 10 s, it reads the rules of `.commitlintrc` or `.commitlintrc.json`.
 * @param root - The repo root.
 * @returns The limits, empty when the repo has no commitlint config.
 */
export function commitlintRules(root: string): CommitRules {
  const known = cache.get(root);
  if (known) return known;
  const rules = readRules(root);
  const max = rules?.['header-max-length'];
  const types = list(rules?.['type-enum']);
  const scopes = list(rules?.['scope-enum']);
  const found: CommitRules = {
    ...(types ? { types } : {}),
    ...(scopes ? { scopes } : {}),
    ...(max && max[0] > 0 && typeof max[2] === 'number' ? { headerMax: max[2] } : {}),
  };
  cache.set(root, found);
  return found;
}
