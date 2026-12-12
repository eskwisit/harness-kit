import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { readHarness } from './harness-file.ts';
import { parseSkill } from './parse-skill.ts';

/**
 * Finds the problems of one skill: a bad harness.json, or a SKILL.md with shell steps or rules that are not in the harness.
 * @param root - The repo root.
 * @param file - The path of the SKILL.md, relative to the root.
 * @returns The messages, empty if the skill is correct.
 */
export function skillProblems(root: string, file: string): string[] {
  const harness = readHarness(root, file);
  if (typeof harness === 'string') return [harness];
  const parsed = parseSkill(readFileSync(join(root, file), 'utf8'), dirname(file).split('/').pop());
  const known = new Set(harness?.rules ?? []);
  const unmoved = parsed.steps.length > 0 || parsed.rules.some((r) => !known.has(r));
  return unmoved ? ['SKILL.md has shell steps or rules that are not in harness.json: run hk skills migrate'] : [];
}
