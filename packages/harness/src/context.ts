import { globSync } from 'node:fs';
import { join } from 'node:path';
import { exportNames } from './export-names.ts';
import type { Profile } from './profile.ts';
import { packRules, select } from './rules.ts';
import { role as getRole } from './superagent/roles.ts';

export function context(profile: Profile, paths: string[], roleId?: string): string {
  const r = roleId ? getRole(roleId) : null;
  const head = [
    `repo ${profile.name}: ${profile.workspace}, ${profile.pm}, selector prefix ${profile.prefix}`,
    profile.designSystem.length ? `design system: ${profile.designSystem.join(', ')}${profile.figma ? `, figma ${profile.figma}` : ''}` : '',
    r ? `role ${r.id}: ${r.does}. Gate: hk gate ${r.id} (checks${r.commands.filter((k) => profile.commands[k]).map((k) => `, ${k}`).join('')})` : '',
  ].filter(Boolean);
  const rules = select(packRules(profile.packs), paths, roleId).map((x) => `- ${x.text}`);
  return [...head, ...rules, ...catalogs(profile, roleId)].join('\n');
}

function catalogs(profile: Profile, roleId?: string): string[] {
  const globs = roleId ? (profile.catalogs[roleId] ?? []) : [];
  return globs
    .flatMap((g) => globSync(g, { cwd: profile.root }))
    .sort()
    .map((file) => `exports ${file}: ${exportNames(join(profile.root, file)).join(', ')}`);
}
