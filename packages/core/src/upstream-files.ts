import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolvePlugins } from './plugin.ts';
import type { Profile } from './profile.ts';
import { upstreamSkill } from './upstream-skill.ts';

/** The folders that hold the Agent Skills that hk writes: the cross-client folder and the folder of Claude Code. */
export const SKILL_DIRS = ['.agents/skills', '.claude/skills'];

const SKILL = 'SKILL.md';
const OWNER = /^metadata:\n {2}generator: hk$/m;

/**
 * Gives the Agent Skill files of the plugins of the repo that have an upstream.
 * @param profile - The repo profile.
 * @returns The text of each file, by path relative to the repo root.
 */
export function upstreamFiles(profile: Profile): Record<string, string> {
  const skills = resolvePlugins(profile.root, profile.plugins).flatMap((p): [string, string][] => (p.id && p.upstream ? [[p.id, upstreamSkill(p.id, p.upstream)]] : []));
  return Object.fromEntries(SKILL_DIRS.flatMap((dir) => skills.map(([id, text]) => [`${dir}/hk-${id}/${SKILL}`, text])));
}

/**
 * Finds the skill files that hk wrote earlier and that the repo does not need now. A skill of the user stays.
 * @param root - The repo root.
 * @param keep - The files that hk keeps, by path.
 * @returns The paths of the stale skill files, relative to the repo root.
 */
export function staleSkills(root: string, keep: Record<string, string>): string[] {
  return SKILL_DIRS.flatMap((dir) => (existsSync(join(root, dir)) ? readdirSync(join(root, dir)) : []).filter((d) => d.startsWith('hk-')).map((d) => `${dir}/${d}/${SKILL}`)).filter((rel) => !(rel in keep) && existsSync(join(root, rel)) && OWNER.test(readFileSync(join(root, rel), 'utf8')));
}
