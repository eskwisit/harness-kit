import { matchesGlob } from 'node:path';
import { findSkills } from './discover.ts';
import { readHarness } from './harness-file.ts';

/**
 * Gives the rules of the skills whose globs match the paths.
 * @param root - The repo root.
 * @param paths - The paths that the agent works on.
 * @returns One line for each rule: `- skill <name>: <rule>`.
 */
export function skillContext(root: string, paths: string[]): string[] {
  const lines: string[] = [];
  for (const file of findSkills(root)) {
    const h = readHarness(root, file);
    if (!h || typeof h === 'string' || !h.globs.length) continue;
    if (paths.some((p) => h.globs.some((g) => matchesGlob(p, g)))) lines.push(...h.rules.map((r) => `- skill ${h.name}: ${r}`));
  }
  return lines;
}
