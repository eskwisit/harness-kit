import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { SKILL_DIRS } from './types.ts';

/**
 * Finds the SKILL.md files of a repo.
 * @param root - The repo root.
 * @returns The paths relative to the root, sorted.
 */
export function findSkills(root: string): string[] {
  const found: string[] = [];
  for (const dir of SKILL_DIRS) {
    const base = join(root, dir);
    if (!existsSync(base)) continue;
    for (const e of readdirSync(base, { withFileTypes: true })) {
      if (e.isDirectory() && existsSync(join(base, e.name, 'SKILL.md'))) found.push(`${dir}/${e.name}/SKILL.md`);
    }
  }
  return found.sort();
}
