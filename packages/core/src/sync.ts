import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { agentFiles } from './agent-files.ts';
import { agentPermissions } from './agent-permissions.ts';
import { baseAllow } from './base-allow.ts';
import { repoSubagentFolders } from './agent-registry.ts';
import { claudeDirectories, syncClaudeLocal } from './claude-local-settings.ts';
import { readOwned, recordOwned, type OwnedSettings } from './owned-settings.ts';
import { migrateRelease } from './migrate-release.ts';
import { sessionsOn } from './session.ts';
import type { Profile } from './profile.ts';
import { staleSkills, upstreamFiles } from './upstream-files.ts';
import { AGENT_PREFIX, hkCommand, PI_AGENTS_DIR, piSubagents } from './subagents.ts';

/** The first line of the hk section in AGENTS.md. */
export const BLOCK_START = '<!-- hk:start -->';

/** The last line of the hk section in AGENTS.md. */
export const BLOCK_END = '<!-- hk:end -->';

const OLD_HEAD = 'hk sync writes this file. Do not edit it.';

/**
 * Gives the hk section of AGENTS.md. The section tells how to get the rules of hk. The hook gives them to the agent, and the repo subagent files hold the shared ones.
 * @param profile - The repo profile.
 * @returns The section, with its start and end lines.
 */
export function block(profile: Profile): string {
  const hk = hkCommand(profile);
  return [
    BLOCK_START,
    '',
    `hk gives its rules to the agent at the start of each session. If your agent does not run \`${hk} hook\`, get them with: \`${hk} rules\`.`,
    '',
    BLOCK_END,
    '',
  ].join('\n');
}

/**
 * Puts the hk section into the text of AGENTS.md. The text before and after the section stays.
 * @param current - The text of AGENTS.md, or null when the file does not exist.
 * @param text - The hk section.
 * @returns The new text of AGENTS.md.
 */
export function mergeAgents(current: string | null, text: string): string {
  const start = current?.indexOf(BLOCK_START) ?? -1;
  const end = current?.indexOf(BLOCK_END) ?? -1;
  if (current && start >= 0 && end > start) return current.slice(0, start) + text.trimEnd() + current.slice(end + BLOCK_END.length);
  if (!current?.trim() || current.includes(OLD_HEAD)) return `# Agents\n\n${text}`;
  return `${current.trimEnd()}\n\n${text}`;
}

/**
 * Adds the import of AGENTS.md to the text of CLAUDE.md.
 * @param current - The text of CLAUDE.md, or null when the file does not exist.
 * @returns The new text of CLAUDE.md.
 */
export function mergeClaude(current: string | null): string {
  if (!current?.trim()) return '@AGENTS.md\n';
  return current.includes('@AGENTS.md') ? current : `@AGENTS.md\n\n${current}`;
}

const read = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8') : null);

/**
 * Gives the files that hk keeps current: AGENTS.md, CLAUDE.md, the hook config files of Codex, Cursor and Antigravity,
 * the settings files of Claude Code, Codex and Cursor, and the subagent files of each role.
 * @param profile - The repo profile.
 * @returns The new text of each file, by path relative to the repo root.
 */
export function files(profile: Profile): Record<string, string> {
  return desired(profile, (rel) => read(join(profile.root, rel)), readOwned(profile.root));
}

function desired(profile: Profile, before: (rel: string) => string | null, owned: OwnedSettings): Record<string, string> {
  return {
    'AGENTS.md': mergeAgents(before('AGENTS.md'), block(profile)),
    'CLAUDE.md': mergeClaude(before('CLAUDE.md')),
    ...agentFiles(profile, before),
    ...agentPermissions(profile.agents, before, owned, baseAllow(profile)).files,
    ...upstreamFiles(profile),
  };
}

const isAgentFile = (rel: string) => repoSubagentFolders().some(({ dir, ext }) => rel.startsWith(`${dir}/${AGENT_PREFIX}`) && rel.endsWith(ext));

function atBase(root: string, base: string, rel: string): string | null {
  try {
    return execFileSync('git', ['show', `${base}:${rel}`], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
}

/**
 * Finds the changed files that hk wrote: a file that is equal to what hk makes from its base version, or a removed subagent file of hk.
 * @param profile - The repo profile.
 * @param base - The git revision of the base.
 * @param changed - The changed paths, relative to the repo root.
 * @returns The changed paths that hk wrote.
 */
export function generated(profile: Profile, base: string, changed: string[]): string[] {
  const want = desired(profile, (rel) => atBase(profile.root, base, rel), readOwned(profile.root));
  const now = (rel: string) => read(join(profile.root, rel));
  const hkFile = (rel: string) => isAgentFile(rel) && !(rel in want) && now(rel) === null;
  return changed.filter((rel) => (rel in want ? now(rel) === want[rel] : hkFile(rel)));
}

/**
 * Finds the changed files that an earlier version of hk wrote. For such a file, hk sync makes the same text as from the start version.
 * The user text of such a file did not change. Thus hk sync corrects the file, and an approval of the user is not necessary.
 * @param profile - The repo profile.
 * @param base - The git revision of the start version.
 * @param changed - The changed paths, relative to the repo root.
 * @returns The changed paths that hk sync corrects.
 */
export function outdated(profile: Profile, base: string, changed: string[]): string[] {
  const want = desired(profile, (rel) => atBase(profile.root, base, rel), readOwned(profile.root));
  const cur = files(profile);
  const gone = new Set(extra(profile, cur));
  const now = (rel: string) => read(join(profile.root, rel));
  return changed.filter((rel) => now(rel) !== (cur[rel] ?? null) && (rel in cur ? cur[rel] === want[rel] : gone.has(rel)));
}

function extra(profile: Profile, keep: Record<string, string>): string[] {
  return repoSubagentFolders().flatMap(({ dir: rel }) => {
    const dir = join(profile.root, rel);
    return existsSync(dir) ? readdirSync(dir).map((f) => `${rel}/${f}`) : [];
  }).filter((rel) => isAgentFile(rel) && !(rel in keep)).concat(staleSkills(profile.root, keep));
}

/**
 * Writes the files that hk keeps current and removes the subagent files of roles that the repo does not have.
 * It records the settings entries that hk wrote, so a later sync can remove them.
 * It also writes the local Claude Code settings file. That file is different on each machine, so the check and the returned paths do not include it.
 * @param profile - The repo profile.
 * @param check - When true, writes nothing and only gives the stale files.
 * @returns The paths that were stale.
 */
export function sync(profile: Profile, check: boolean): string[] {
  const want = files(profile);
  const stale = Object.entries(want).filter(([rel, text]) => read(join(profile.root, rel)) !== text);
  const gone = extra(profile, want);
  if (!check) {
    for (const [rel, text] of stale) {
      mkdirSync(dirname(join(profile.root, rel)), { recursive: true });
      writeFileSync(join(profile.root, rel), text);
    }
    for (const rel of gone) rmSync(join(profile.root, rel));
    recordOwned(profile.root, agentPermissions(profile.agents, () => null, {}, baseAllow(profile)).entries);
    syncClaudeLocal(profile.root, claudeDirectories(profile.root, sessionsOn(profile)));
    migrateRelease(profile.root);
  }
  return [...stale.map(([rel]) => rel), ...gone];
}

/**
 * Writes the PI-Desktop subagent files of the roles of the repo. All repos share the folder, so hk removes no file in it.
 * @param profile - The repo profile.
 * @param dir - The folder of the PI-Desktop subagent files.
 * @returns The paths of the files that hk wrote.
 */
export function syncPi(profile: Profile, dir: string = PI_AGENTS_DIR): string[] {
  const stale = Object.entries(piSubagents(profile)).filter(([name, text]) => read(join(dir, name)) !== text);
  if (stale.length) mkdirSync(dir, { recursive: true });
  for (const [name, text] of stale) writeFileSync(join(dir, name), text);
  return stale.map(([name]) => join(dir, name));
}
