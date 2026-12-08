import { matchesGlob } from 'node:path';
import { angular } from './packs/angular.ts';
import { a11y } from './packs/a11y.ts';
import { nx } from './packs/nx.ts';
import { conventions } from './packs/conventions.ts';

export type Rule = {
  id: string;
  text: string;
  globs?: string[];
  roles?: string[];
};

export const PACKS: Record<string, Rule[]> = { angular, a11y, conventions, nx };

export const CORE: Rule[] = [
  { id: 'core.no-comments', text: 'Do not write comments. Use clear names.' },
  { id: 'core.jsdoc', text: 'Write one JSDoc on each exported declaration and public method: a summary of what it does, @param and @returns. Do not tell why you changed it.' },
  { id: 'core.no-invent', text: 'Do not invent APIs, files or facts. Read the code first.' },
  { id: 'core.no-bypass', text: 'Do not add eslint-disable, @ts-ignore, @ts-expect-error, .only, .skip or --no-verify.' },
  { id: 'core.small', text: 'Keep files and functions in the line limits. Split a file when it grows.' },
  { id: 'core.one-concept', text: 'Put one concept in each file.' },
];

export function packRules(packs: string[]): Rule[] {
  const unknown = packs.filter((p) => !PACKS[p]);
  if (unknown.length) throw new Error(`unknown rule pack: ${unknown.join(', ')}`);
  return [...CORE, ...packs.flatMap((p) => PACKS[p] ?? [])];
}

const touches = (rule: Rule, paths: string[]) =>
  !rule.globs || paths.length === 0 || paths.some((p) => rule.globs!.some((g) => matchesGlob(p, g)));

const forRole = (rule: Rule, role?: string) => !rule.roles || !role || rule.roles.includes(role);

export function select(rules: Rule[], paths: string[], role?: string): Rule[] {
  return rules.filter((r) => touches(r, paths) && forRole(r, role));
}
