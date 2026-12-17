import { globSync } from 'node:fs';
import { join } from 'node:path';
import { exportNames } from './export-names.ts';
import type { Profile } from './profile.ts';
import { pluginRules } from './plugin.ts';
import { languageRules } from './languages.ts';
import { CORE, select } from './rules.ts';
import { role as getRole, type Role } from './roles.ts';
import { subagentRules } from './hk-rules.ts';
import { agentRules } from './agent-settings.ts';
import { librariesLine } from './libraries-line.ts';
import { hasMumble } from './has-mumble.ts';
import { hkCommand } from './subagents.ts';
import { profileMcpLines } from './mcp/profile-mcp-lines.ts';

export function context(profile: Profile, paths: string[], roleId?: string): string {
  const r = roleId ? getRole(roleId, profile) : null;
  const head = [
    `repo ${profile.name}: ${profile.workspace}, ${profile.pm}${profile.prefix ? `, selector prefix ${profile.prefix}` : ''}`,
    profile.tools?.length ? `tools: ${profile.tools.join(', ')}` : '',
    librariesLine(profile.root),
    profile.uiLibraries.length ? `ui libraries: ${profile.uiLibraries.join(', ')}` : '',
    profile.design.length ? `design: ${profile.design.join(', ')}. Read these files before UI work. Use their tokens and layout.` : '',
    r ? `role ${r.id}: ${r.does}. Gate: hk gate ${r.id} (checks${r.commands.filter((k) => profile.commands[k]).map((k) => `, ${k}`).join('')})` : '',
    ...(r ? roleLimits(r) : []),
  ].filter(Boolean);
  const rules = select([...CORE, ...languageRules(profile), ...pluginRules(profile)], paths, roleId, profile.root).map((x) => `- ${x.text}`);
  return [...head, ...rules, ...sharedRules(profile, roleId), ...catalogs(profile, roleId)].join('\n');
}

function sharedRules(profile: Profile, roleId?: string): string[] {
  const hk = hkCommand(profile);
  const lines = [...(roleId ? subagentRules(profile) : []), ...agentRules(profile.agents, hk, hasMumble(profile.root)), ...profileMcpLines(profile, roleId, true)];
  return lines.length ? ['Rules:', ...[...new Set(lines)].map((l) => `- ${l}`)] : [];
}

function catalogs(profile: Profile, roleId?: string): string[] {
  const globs = roleId ? (profile.catalogs[roleId] ?? []) : [];
  return globs
    .flatMap((g) => globSync(g, { cwd: profile.root }))
    .sort()
    .map((file) => `exports ${file}: ${exportNames(join(profile.root, file)).join(', ')}`);
}

function roleLimits(r: Role): string[] {
  const write = r.write.length ? `role ${r.id} can change only: ${r.write.join(', ')}` : `role ${r.id} must not change files`;
  return [write, r.deny?.length ? `role ${r.id} must not change an existing file that matches: ${r.deny.join(', ')}` : '', ...r.lines.map((l) => `role ${r.id}: ${l}`)];
}
