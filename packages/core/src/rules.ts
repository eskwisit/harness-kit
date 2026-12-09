import { matchesGlob } from 'node:path';

export type Rule = {
  id: string;
  text: string;
  globs?: string[];
  roles?: string[];
};

export const CORE: Rule[] = [
  { id: 'core.no-comments', text: 'Do not write comments. Use clear names.' },
  { id: 'core.jsdoc', text: 'Write one JSDoc on each exported declaration and public method: a summary of what it does, @param and @returns. Do not tell why you changed it.' },
  { id: 'core.no-invent', text: 'Do not invent APIs, files or facts. Read the code first.' },
  { id: 'core.no-bypass', text: 'Do not add eslint-disable, @ts-ignore, @ts-expect-error, .only, .skip or --no-verify.' },
  { id: 'core.small', text: 'Keep files and functions in the line limits. Split a file when it grows.' },
  { id: 'core.one-concept', text: 'Put one concept in each file.' },
];


const touches = (rule: Rule, paths: string[]) =>
  !rule.globs || paths.length === 0 || paths.some((p) => rule.globs!.some((g) => matchesGlob(p, g)));

const forRole = (rule: Rule, role?: string) => !rule.roles || !role || rule.roles.includes(role);

export function select(rules: Rule[], paths: string[], role?: string): Rule[] {
  return rules.filter((r) => touches(r, paths) && forRole(r, role));
}
