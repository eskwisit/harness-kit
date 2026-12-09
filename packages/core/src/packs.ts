import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { a11y } from './packs/a11y.ts';
import { angular } from './packs/angular.ts';
import { conventions } from './packs/conventions.ts';
import { nx } from './packs/nx.ts';
import type { Role } from './roles.ts';
import type { Rule } from './rules.ts';

/** A rule pack: rules and roles for one stack. A pack with `detect` plugs in when the repo uses its stack. */
export type Pack = { id: string; detect?: (root: string) => boolean; rules: Rule[]; roles?: Role[] };

/** The known packs, by id. */
export const PACKS: Record<string, Pack> = Object.fromEntries([angular, a11y, conventions, nx].map((p) => [p.id, p]));

/**
 * Tells if a repo depends on a package, from its root package.json.
 * @param root - The repo root.
 * @param name - The package name.
 * @returns True when the package is in the dependencies or the dev dependencies.
 */
export function dependsOn(root: string, name: string): boolean {
  const file = join(root, 'package.json');
  if (!existsSync(file)) return false;
  const pkg = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Record<string, string> | undefined>;
  return !!(pkg['dependencies']?.[name] ?? pkg['devDependencies']?.[name]);
}

/**
 * Finds the packs that a repo uses.
 * @param root - The repo root.
 * @returns The ids of the packs whose `detect` is true for the repo.
 */
export function detectPacks(root: string): string[] {
  return Object.values(PACKS).filter((p) => p.detect?.(root)).map((p) => p.id);
}

function known(packs: string[]): Pack[] {
  const unknown = packs.filter((p) => !PACKS[p]);
  if (unknown.length) throw new Error(`unknown rule pack: ${unknown.join(', ')}. Packs: ${Object.keys(PACKS).join(', ')}`);
  return packs.map((p) => PACKS[p]!);
}

/**
 * Gives the rules of some packs.
 * @param packs - The pack ids.
 * @returns The rules of the packs, in pack sequence.
 */
export function packRules(packs: string[]): Rule[] {
  return known(packs).flatMap((p) => p.rules);
}

/**
 * Gives the roles of some packs.
 * @param packs - The pack ids.
 * @returns The roles of the packs, in pack sequence.
 */
export function packRoles(packs: string[]): Role[] {
  return known(packs).flatMap((p) => p.roles ?? []);
}
