import { matchesGlob } from 'node:path';
import { inRange } from './in-range.ts';
import { installedVersion } from './installed-version.ts';

export type Rule = {
  id: string;
  text: string;
  globs?: string[];
  roles?: string[];
  pkg?: string;
  since?: string;
  until?: string;
};

export const CORE: Rule[] = [
  { id: 'core.no-comments', text: 'Do not write comments. Use clear names.' },
  { id: 'core.no-invent', text: 'Do not invent APIs, files or facts. Read the code first.' },
  { id: 'core.no-skip-hooks', text: 'Do not skip the git hooks.' },
  { id: 'core.small', text: 'Keep files and functions in the line limits. Split a file when it grows.' },
  { id: 'core.one-concept', text: 'Put one concept in each file.' },
];


const touches = (rule: Rule, paths: string[]) =>
  !rule.globs || paths.length === 0 || paths.some((p) => rule.globs!.some((g) => matchesGlob(p, g)));

const forRole = (rule: Rule, role?: string) => !rule.roles || !role || rule.roles.includes(role);

export function select(rules: Rule[], paths: string[], role?: string): Rule[] {
  return rules.filter((r) => touches(r, paths) && forRole(r, role));
}

/**
 * Keeps the rules that fit the installed package versions of a repo.
 * A rule without `pkg` stays. A rule with `pkg` stays when the version is in [since, until). When the version is unknown, it stays only without `until`.
 * @param rules - The rules.
 * @param root - The repo root.
 * @returns The rules that apply.
 */
export function forVersions(rules: Rule[], root: string): Rule[] {
  return rules.filter((r) => {
    if (!r.pkg) return true;
    const version = installedVersion(root, r.pkg);
    return version ? inRange(version, r.since, r.until) : !r.until;
  });
}
