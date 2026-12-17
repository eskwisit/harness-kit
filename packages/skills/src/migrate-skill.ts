import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { parseSkill } from './parse-skill.ts';
import { readHarness } from './harness-file.ts';
import { trimmed } from './trimmed.ts';
import { HARNESS_FILE, type SkillHarness } from './types.ts';

/** The counts that one migration gives. */
export type MigrateSummary = { file: string; name: string; rules: number; steps: number; forbid: number; globs: number; changed: boolean };

const merge = <T>(old: T[], added: T[], key: (t: T) => string): T[] => {
  const seen = new Set<string>();
  return [...old, ...added].filter((i) => !seen.has(key(i)) && !!seen.add(key(i)));
};

const same = (path: string, text: string) => existsSync(path) && readFileSync(path, 'utf8') === text;

/**
 * Moves the rules, steps, forbidden patterns and globs of a SKILL.md into its harness.json, and trims the SKILL.md. A second run changes nothing.
 * @param root - The repo root.
 * @param file - The path of the SKILL.md, relative to the root.
 * @param options - With `dryRun`, no file is written.
 * @returns The counts of the harness after the merge.
 */
export function migrateSkill(root: string, file: string, options: { dryRun?: boolean } = {}): MigrateSummary {
  const skillPath = resolve(root, file);
  const harnessPath = join(dirname(skillPath), HARNESS_FILE);
  const parsed = parseSkill(readFileSync(skillPath, 'utf8'), basename(dirname(skillPath)));
  const old = readHarness(root, file);
  if (typeof old === 'string') throw new Error(`${file}: ${old}`);
  const lead = parsed.description ? -1 : parsed.kept.findIndex((l) => l.trim() !== '' && !l.startsWith('#'));
  const kept = lead < 0 ? parsed.kept : parsed.kept.filter((_, i) => i !== lead);
  const summary = lead < 0 ? parsed.description : parsed.kept[lead]!.trim();
  const name = parsed.name || old?.name || basename(dirname(skillPath));
  const harness: SkillHarness = {
    name,
    description: summary || old?.description || '',
    globs: merge(old?.globs ?? [], parsed.globs, String),
    rules: merge(old?.rules ?? [], parsed.rules, String),
    steps: merge(old?.steps ?? [], parsed.steps, (s) => s.cmd),
    forbid: merge(old?.forbid ?? [], parsed.forbid, (f) => f.pattern),
  };
  const json = `${JSON.stringify(harness, null, 2)}\n`;
  const md = trimmed({ frontmatter: parsed.frontmatter, name, description: harness.description, kept });
  const changed = !same(harnessPath, json) || !same(skillPath, md);
  if (changed && !options.dryRun) {
    writeFileSync(harnessPath, json);
    writeFileSync(skillPath, md);
  }
  return { file, name, rules: harness.rules.length, steps: harness.steps.length, forbid: harness.forbid.length, globs: harness.globs.length, changed };
}
