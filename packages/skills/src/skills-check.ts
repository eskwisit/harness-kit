import { dirname, matchesGlob } from 'node:path';
import { finding, live, type Check, type Finding } from '@eskwisit/core';
import { findSkills } from './discover.ts';
import { readHarness } from './harness-file.ts';
import { skillProblems } from './skill-problems.ts';
import type { SkillHarness } from './types.ts';

function forbidden(h: SkillHarness, dir: string, files: string[], read: (p: string) => string): Finding[] {
  if (!h.globs.length || !h.forbid.length) return [];
  const found: Finding[] = [];
  for (const f of files.filter((p) => !p.startsWith(`${dir}/`) && h.globs.some((g) => matchesGlob(p, g)))) {
    const lines = read(f).split('\n');
    for (const { pattern, message } of h.forbid) {
      const re = new RegExp(pattern);
      lines.forEach((l, i) => re.test(l) && found.push(finding('skills', f, message, i + 1)));
    }
  }
  return found;
}

/** Gate check: the harness.json of a changed skill is valid, a changed SKILL.md has no unmigrated steps or rules, and the changed files obey the forbidden patterns of each skill. */
export const skillsCheck: Check = (input) => {
  const root = input.profile.root;
  if (!root) return [];
  const files = live(input).map((c) => c.path);
  const found: Finding[] = [];
  for (const file of findSkills(root)) {
    const dir = dirname(file);
    if (files.some((f) => f.startsWith(`${dir}/`))) found.push(...skillProblems(root, file).map((m) => finding('skills', m.startsWith('SKILL.md') ? file : `${dir}/harness.json`, m)));
    const h = readHarness(root, file);
    if (h && typeof h !== 'string') found.push(...forbidden(h, dir, files, input.read));
  }
  return found;
};
