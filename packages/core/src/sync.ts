import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Profile } from './profile.ts';

export function files(profile: Profile): Record<string, string> {
  const hk = profile.pm === 'pnpm' ? 'pnpm hk' : 'npx hk';
  const agents = [
    '# Agents',
    '',
    'hk sync writes this file. Do not edit it.',
    '',
    `- Before you change files, run: \`${hk} context <paths> --role <role>\`. Roles: \`${hk} roles\`.`,
    `- Before you stop, run: \`${hk} gate <role>\`. Correct each finding. Do not bypass a check.`,
    `- Commit only with: \`${hk} commit -m "<type>(<scope>): <summary>" -- <paths>\`.`,
    `- For parallel work, run: \`${hk} plan "<request>"\`, then \`${hk} run\`.`,
    `- Write prose in ASD-STE100. Check it with: \`${hk} ste <files>\`.`,
    '- Do not write comments in code. Write a JSDoc on each exported declaration and public method only.',
    `- Found a trap: make it a test or a lint rule. Else run: \`${hk} notes add gotcha "<title>" --paths "<globs>" --body "<cause -> fix>"\`.`,
    `- Made a selection that others must follow: \`${hk} notes add decision "<title>" --paths "<globs>" --body "<context -> selection -> why>"\`.`,
    `- A note is incorrect: edit it. A note is expired: \`${hk} notes retire <slug> [--by <new-slug>]\`.`,
    '',
  ].join('\n');
  return { 'AGENTS.md': agents, 'CLAUDE.md': '@AGENTS.md\n' };
}

export function sync(profile: Profile, check: boolean): string[] {
  const stale: string[] = [];
  for (const [rel, text] of Object.entries(files(profile))) {
    const file = join(profile.root, rel);
    const same = existsSync(file) && readFileSync(file, 'utf8') === text;
    if (same) continue;
    stale.push(rel);
    if (!check) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, text);
    }
  }
  return stale;
}
