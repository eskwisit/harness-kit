import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { docStyles } from './languages.ts';
import type { Profile } from './profile.ts';
import { AGENT_PREFIX, AGENTS_DIR, hkCommand, subagents } from './subagents.ts';

/** The first line of the hk section in AGENTS.md. */
export const BLOCK_START = '<!-- hk:start -->';

/** The last line of the hk section in AGENTS.md. */
export const BLOCK_END = '<!-- hk:end -->';

const OLD_HEAD = 'hk sync writes this file. Do not edit it.';

/**
 * Gives the hk section of AGENTS.md: the rules of hk for the agent of the repo.
 * @param profile - The repo profile.
 * @returns The section, with its start and end lines.
 */
export function block(profile: Profile): string {
  const hk = hkCommand(profile);
  return [
    BLOCK_START,
    'hk writes this section at the start of each session. Write your own text before or after it.',
    '',
    `- Before you change files, run: \`${hk} context <paths> --role <role>\`. Roles: \`${hk} roles\`.`,
    `- Before you stop, run: \`${hk} gate <role>\`. Correct each finding. Do not bypass a check.`,
    `- Commit only with: \`${hk} commit -m "<type>(<scope>): <summary>" -- <paths>\`.`,
    `- For a request that changes files of more than one role, run: \`${hk} plan "<request>"\`, then \`${hk} run\`.`,
    ...(profile.worktrees.exclude.includes('**')
      ? [`- Work in this checkout. Do not make a git worktree. \`${hk} run\` does one ticket at a time here.`]
      : []),
    `- Give a specific task to the subagent \`hk-<role>\`. Roles: \`${hk} roles\`.`,
    `- If your agent does not run \`${hk} hook\`, run \`${hk} agents start --role <role> --goal "<goal>"\` for each subagent, then \`${hk} agents end <id>\`. To see all agents, run: \`${hk} agents\`.`,
    `- Write prose in ASD-STE100. Check it with: \`${hk} ste <files>\`.`,
    '- Do not write comments in code.',
    `- Write a doc comment on each exported declaration and public method: ${docStyles(profile)}. Do not write a doc comment on other code.`,
    `- Found a trap: make it a test or a lint rule. Else run: \`${hk} notes add "<cause> -> <fix>" --path <file or folder>\`.`,
    `- A gotcha is incorrect or expired: \`${hk} notes rm <file> "<words of the gotcha>"\`.`,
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
 * Gives the files that hk keeps current: AGENTS.md, CLAUDE.md and one subagent file for each role.
 * @param profile - The repo profile.
 * @returns The new text of each file, by path relative to the repo root.
 */
export function files(profile: Profile): Record<string, string> {
  return desired(profile, (rel) => read(join(profile.root, rel)));
}

function desired(profile: Profile, before: (rel: string) => string | null): Record<string, string> {
  return { 'AGENTS.md': mergeAgents(before('AGENTS.md'), block(profile)), 'CLAUDE.md': mergeClaude(before('CLAUDE.md')), ...subagents(profile) };
}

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
  const want = desired(profile, (rel) => atBase(profile.root, base, rel));
  const now = (rel: string) => read(join(profile.root, rel));
  const hkFile = (rel: string) => rel.startsWith(`${AGENTS_DIR}/${AGENT_PREFIX}`) && !(rel in want) && now(rel) === null;
  return changed.filter((rel) => (rel in want ? now(rel) === want[rel] : hkFile(rel)));
}

function extra(profile: Profile, keep: Record<string, string>): string[] {
  const dir = join(profile.root, AGENTS_DIR);
  if (!existsSync(dir)) return [];
  const names = readdirSync(dir).filter((f) => f.startsWith(AGENT_PREFIX) && f.endsWith('.md'));
  return names.map((f) => `${AGENTS_DIR}/${f}`).filter((rel) => !(rel in keep));
}

/**
 * Writes the files that hk keeps current and removes the subagent files of roles that the repo does not have.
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
  }
  return [...stale.map(([rel]) => rel), ...gone];
}
