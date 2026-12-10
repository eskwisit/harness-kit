import { globSync } from 'node:fs';
import { join } from 'node:path';
import { exportNames } from './export-names.ts';
import type { Profile } from './profile.ts';
import { pluginRules } from './plugin.ts';
import { languageRules } from './languages.ts';
import { CORE, select } from './rules.ts';
import { role as getRole } from './roles.ts';

export function context(profile: Profile, paths: string[], roleId?: string): string {
  const r = roleId ? getRole(roleId, profile) : null;
  const head = [
    `repo ${profile.name}: ${profile.workspace}, ${profile.pm}${profile.prefix ? `, selector prefix ${profile.prefix}` : ''}`,
    profile.tools?.length ? `tools: ${profile.tools.join(', ')}` : '',
    profile.uiLibraries.length ? `ui libraries: ${profile.uiLibraries.join(', ')}` : '',
    profile.design.length ? `design: ${profile.design.join(', ')}. Read these files before UI work. Use their tokens and layout.` : '',
    r ? `role ${r.id}: ${r.does}. Gate: hk gate ${r.id} (checks${r.commands.filter((k) => profile.commands[k]).map((k) => `, ${k}`).join('')})` : '',
  ].filter(Boolean);
  const rules = select([...CORE, ...languageRules(profile), ...pluginRules(profile)], paths, roleId).map((x) => `- ${x.text}`);
  return [...head, ...rules, ...catalogs(profile, roleId)].join('\n');
}

function catalogs(profile: Profile, roleId?: string): string[] {
  const globs = roleId ? (profile.catalogs[roleId] ?? []) : [];
  return globs
    .flatMap((g) => globSync(g, { cwd: profile.root }))
    .sort()
    .map((file) => `exports ${file}: ${exportNames(join(profile.root, file)).join(', ')}`);
}
