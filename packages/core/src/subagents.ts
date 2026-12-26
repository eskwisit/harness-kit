import { homedir } from 'node:os';
import { join } from 'node:path';
import { hkCommand } from './hk-command.ts';
import { pluginModels } from './plugin.ts';
import type { Profile } from './profile.ts';
import { roles, type Role } from './roles.ts';
import { effortFor, type Effort } from './thinking.ts';

export { hkCommand };

/** The folder of the Claude Code subagent files that hk writes. */
export const AGENTS_DIR = '.claude/agents';

/** The folder of the PI-Desktop subagent files that hk writes. PI-Desktop reads subagents only from this folder of the user. */
export const PI_AGENTS_DIR = join(homedir(), '.agents', 'subagents');

/**
 * Gives the folder of the PI-Desktop subagent files for this process: `HK_PI_AGENTS_DIR`, else {@link PI_AGENTS_DIR}.
 * @returns The folder, or null when `HK_PI_AGENTS_DIR` is `none`.
 */
export function piAgentsDir(): string | null {
  const dir = process.env['HK_PI_AGENTS_DIR'];
  return dir === 'none' ? null : (dir ?? PI_AGENTS_DIR);
}

/** The folder of the Codex subagent files that hk writes. */
export const CODEX_AGENTS_DIR = '.codex/agents';

/** The folder of the Antigravity subagent files that hk writes. */
export const ANTIGRAVITY_AGENTS_DIR = '.agents/agents';

/** The prefix of the names of the subagent files that hk writes. */
export const AGENT_PREFIX = 'hk-';

const READ_TOOLS = ['Read', 'Glob', 'Grep', 'Bash'];
const WRITE_TOOLS = [...READ_TOOLS, 'Edit', 'Write'];
const AG_READ = ['read_file', 'run_command', 'send_message'];
const AG_WRITE = [...AG_READ, 'edit_file', 'write_file'];

const CLAUDE_PREFIX = 'anthropic/';
const capped = (e: Effort): Effort => (e === 'max' ? 'xhigh' : e);
const effortLine = (e: Effort, line: (e: Effort) => string): string[] => (e === 'off' ? [] : [line(e)]);

const code = (items: string[]) => items.map((i) => `\`${i}\``).join(', ');

/**
 * Gives the instructions of one role for a subagent file: its work, its files and the hk commands to run.
 * @param profile - The repo profile.
 * @param r - The role.
 * @returns The lines of the instructions.
 */
export function roleBody(profile: Profile, r: Role): string[] {
  const hk = hkCommand(profile);
  const head = [`You are the \`${r.id}\` role of this repo. Your work: ${r.does}.`, '', `- Before you start, run: \`${hk} context <paths> --role ${r.id}\`. It gives the rules of the repo. Follow each line.`];
  const lines = r.lines.map((l) => `- ${l}`);
  if (!r.write.length) return [...head, '- Do not change files.', ...lines];
  return [...head, `- Change only the files that match: ${code(r.write)}.`, ...(r.deny?.length ? [`- Do not change an existing file that matches: ${code(r.deny)}.`] : []), ...lines, `- Before you stop, run: \`${hk} gate ${r.id}\`. Correct each finding.`];
}

/**
 * Gives the Claude Code subagent file of one role: its name, its work, its model and its tools.
 * The repo keeps this file in git, so its model and its thinking level come only from the profile: the `models` entry of the role or of its tier, and `thinking`. Without a model, the subagent uses the model of the session.
 * @param profile - The repo profile.
 * @param r - The role.
 * @param models - The models of the role, best first. By default, the Anthropic models of the `models` entry of the role, then of its tier.
 * @returns The text of the file.
 */
export function subagent(profile: Profile, r: Role, models: string[] = claudeModels(profile, r)): string {
  const first = models[0];
  const model = first ? [`model: ${first.slice(first.indexOf('/') + 1)}`] : [];
  const head = ['---', `name: ${AGENT_PREFIX}${r.id}`, `description: Use for ${r.does}.`, ...model, ...effortLine(effortFor(r, profile), (e) => `effort: ${e}`)];
  if (!r.write.length) head.push(`tools: ${READ_TOOLS.join(', ')}`);
  return [...head, '---', '', ...roleBody(profile, r), ''].join('\n');
}

/**
 * Gives the Claude models of a role from the profile: the `models` entry of the role, then of its tier. A model of an other provider is not a Claude model.
 * @param profile - The repo profile.
 * @param r - The role.
 * @returns The models, best first.
 */
export function claudeModels(profile: Profile, r: Role): string[] {
  return [profile.models[r.id] ?? [], profile.models[r.tier] ?? []].flat().filter((m) => !m.includes('/') || m.startsWith(CLAUDE_PREFIX));
}

/**
 * Gives the Codex subagent file of one role, with the thinking level of the role.
 * @param profile - The repo profile.
 * @param r - The role.
 * @returns The TOML text of the file.
 */
export function codexAgent(profile: Profile, r: Role): string {
  const head = [`name = ${JSON.stringify(AGENT_PREFIX + r.id)}`, `description = ${JSON.stringify(`Use for ${r.does}.`)}`];
  head.push(...effortLine(capped(effortFor(r, profile)), (e) => `model_reasoning_effort = ${JSON.stringify(e)}`));
  if (!r.write.length) head.push('sandbox_mode = "read-only"');
  const text = roleBody(profile, r).join('\n');
  const value = text.includes("'''") ? JSON.stringify(text) : `'''\n${text}\n'''`;
  return [...head, `developer_instructions = ${value}`, ''].join('\n');
}

/**
 * Gives the Antigravity subagent file of one role. The subagent uses the model of the session.
 * @param profile - The repo profile.
 * @param r - The role.
 * @returns The text of the file.
 */
export function antigravityAgent(profile: Profile, r: Role): string {
  const tools = r.write.length ? AG_WRITE : AG_READ;
  const head = ['---', `name: ${AGENT_PREFIX}${r.id}`, `description: Use for ${r.does}.`, `tools: [${tools.join(', ')}]`, 'model: inherit', '---'];
  return [...head, '', ...roleBody(profile, r), ''].join('\n');
}

/**
 * Gives the PI-Desktop subagent file of one role. PI-Desktop shares the file between all repos, so the file has no rule of one repo: `hk context` gives these rules.
 * The first model is the model of the subagent. PI-Desktop uses the next models when the first model fails or hits a rate limit. The thinking level comes from `thinking`.
 * @param profile - The repo profile.
 * @param r - The role.
 * @param models - The models of the role, best first. By default, the models that the plugins select.
 * @returns The text of the file.
 */
export function piSubagent(profile: Profile, r: Role, models: string[] = pluginModels(profile, r, 'pi-desktop')): string {
  const [first, ...fallback] = models;
  const head = [
    '---',
    `name: ${AGENT_PREFIX}${r.id}`,
    `description: hk role ${r.id}. Use for ${r.does}.`,
    ...(first ? [`model: ${first}`] : []),
    ...(fallback.length ? [`fallbackModels: [${fallback.join(', ')}]`] : []),
    ...effortLine(capped(effortFor(r, profile)), (e) => `thinkingLevel: ${e}`),
    `tools: [${(r.write.length ? WRITE_TOOLS : READ_TOOLS).join(', ')}]`,
    '---',
  ];
  const run = (args: string) => `\`hk ${args}\` (\`pnpm exec hk\` or \`npx hk\`, as the repo uses)`;
  const lines = [
    `You are the \`${r.id}\` role of hk. Your work: ${r.does}.`,
    '',
    `- Before you start, run: ${run(`context <paths> --role ${r.id}`)}. It gives the files that you can change and the rules of the repo. Follow each line.`,
    ...(r.write.length ? [`- Before you stop, run as one Bash command with a timeout of 1800 s: ${run(`gate ${r.id} --fast`)}. Do not use \`--background\` or \`--wait\`, also when \`hk context\` tells you to. Correct each finding.`] : ['- Do not change files.']),
  ];
  return [...head, '', ...lines, ''].join('\n');
}

/**
 * Gives the PI-Desktop subagent files of all roles of the repo.
 * @param profile - The repo profile.
 * @returns The text of each file, by file name in {@link PI_AGENTS_DIR}.
 */
export function piSubagents(profile: Profile): Record<string, string> {
  return Object.fromEntries(roles(profile).map((r) => [`${AGENT_PREFIX}${r.id}.md`, piSubagent(profile, r)]));
}
