import type { Profile } from './profile.ts';
import { roles, type Role, type Tier } from './roles.ts';

/** The folder of the Claude Code subagent files that hk writes. */
export const AGENTS_DIR = '.claude/agents';

/** The prefix of the names of the subagent files that hk writes. */
export const AGENT_PREFIX = 'hk-';

const FAMILY: Record<Tier, string> = { small: 'haiku', mid: 'sonnet', large: 'opus' };

/**
 * Gives the hk command of the repo for its package manager.
 * @param profile - The repo profile.
 * @returns `pnpm hk` or `npx hk`.
 */
export const hkCommand = (profile: Pick<Profile, 'pm'>): string => (profile.pm === 'pnpm' ? 'pnpm hk' : 'npx hk');

const code = (items: string[]) => items.map((i) => `\`${i}\``).join(', ');

function body(profile: Profile, r: Role): string[] {
  const hk = hkCommand(profile);
  const lines = [`You are the \`${r.id}\` role of this repo. Your work: ${r.does}.`, '', `- Before you start, run: \`${hk} context <paths> --role ${r.id}\`. Follow each gotcha.`];
  if (!r.write.length) return [...lines, '- Do not change files.', ...r.lines.map((l) => `- ${l}`)];
  return [...lines, `- Change only the files that match: ${code(r.write)}.`, ...(r.deny?.length ? [`- Do not change an existing file that matches: ${code(r.deny)}.`] : []), ...r.lines.map((l) => `- ${l}`), `- Before you stop, run: \`${hk} gate ${r.id}\`. Correct each finding.`];
}

/**
 * Gives the Claude Code subagent file of one role: its name, its work, its model tier and its tools.
 * @param profile - The repo profile.
 * @param r - The role.
 * @returns The text of the file.
 */
export function subagent(profile: Profile, r: Role): string {
  const want = profile.models[r.id] ?? profile.models[r.tier] ?? FAMILY[r.tier];
  const model = want.slice(want.lastIndexOf('/') + 1);
  const head = ['---', `name: ${AGENT_PREFIX}${r.id}`, `description: Use for ${r.does}.`, `model: ${model}`];
  if (!r.write.length) head.push('tools: Read, Glob, Grep, Bash');
  return [...head, '---', '', ...body(profile, r), ''].join('\n');
}

/**
 * Gives the subagent files of all roles of the repo, with paths relative to the repo root.
 * @param profile - The repo profile.
 * @returns The text of each file, by path.
 */
export function subagents(profile: Profile): Record<string, string> {
  return Object.fromEntries(roles(profile).map((r) => [`${AGENTS_DIR}/${AGENT_PREFIX}${r.id}.md`, subagent(profile, r)]));
}
