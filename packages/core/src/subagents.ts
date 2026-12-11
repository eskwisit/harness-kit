import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { agentRules } from './agent-settings.ts';
import { hasMumble } from './has-mumble.ts';
import { pluginModels } from './plugin.ts';
import type { Profile } from './profile.ts';
import { roles, type Role } from './roles.ts';

/** The folder of the Claude Code subagent files that hk writes. */
export const AGENTS_DIR = '.claude/agents';

/** The folder of the PI-Desktop subagent files that hk writes. PI-Desktop reads subagents only from this folder of the user. */
export const PI_AGENTS_DIR = join(homedir(), '.agents', 'subagents');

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

/**
 * Gives the hk command of the repo for its package manager. A pnpm repo with its own `hk` script keeps `pnpm hk`, because that script can run hk from source. Other pnpm repos get `pnpm exec hk`, because `pnpm <script>` checks the dependencies before each run.
 * @param profile - The repo profile.
 * @returns `pnpm hk`, `pnpm exec hk` or `npx hk`.
 */
export const hkCommand = (profile: Pick<Profile, 'pm'> & { root?: string }): string => {
  if (profile.pm !== 'pnpm') return 'npx hk';
  return profile.root && hasHkScript(profile.root) ? 'pnpm hk' : 'pnpm exec hk';
};

function hasHkScript(root: string): boolean {
  try {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { scripts?: Record<string, string> };
    return typeof pkg.scripts?.['hk'] === 'string';
  } catch {
    return false;
  }
}

const code = (items: string[]) => items.map((i) => `\`${i}\``).join(', ');

/**
 * Gives the instructions of one role for a subagent file: its work, its files and the hk commands to run.
 * @param profile - The repo profile.
 * @param r - The role.
 * @returns The lines of the instructions.
 */
export function roleBody(profile: Profile, r: Role): string[] {
  const hk = hkCommand(profile);
  const lines = [`You are the \`${r.id}\` role of this repo. Your work: ${r.does}.`, '', `- Before you start, run: \`${hk} context <paths> --role ${r.id}\`. Follow each gotcha.`, ...agentRules(profile.agents, hk, hasMumble(profile.root)).map((l) => `- ${l}`)];
  if (!r.write.length) return [...lines, '- Do not change files.', ...r.lines.map((l) => `- ${l}`)];
  return [...lines, `- Change only the files that match: ${code(r.write)}.`, ...(r.deny?.length ? [`- Do not change an existing file that matches: ${code(r.deny)}.`] : []), ...r.lines.map((l) => `- ${l}`), `- Before you stop, run: \`${hk} gate ${r.id}\`. Correct each finding.`];
}

/**
 * Gives the Claude Code subagent file of one role: its name, its work, its model and its tools.
 * The repo keeps this file in git, so its model comes only from the profile: the `models` entry of the role. Without a model, the subagent uses the model of the session.
 * @param profile - The repo profile.
 * @param r - The role.
 * @param models - The models of the role, best first. By default, the `models` entry of the role in the profile.
 * @returns The text of the file.
 */
export function subagent(profile: Profile, r: Role, models: string[] = [profile.models[r.id] ?? []].flat()): string {
  const first = models[0];
  const head = ['---', `name: ${AGENT_PREFIX}${r.id}`, `description: Use for ${r.does}.`, ...(first ? [`model: ${first.slice(first.indexOf('/') + 1)}`] : [])];
  if (!r.write.length) head.push(`tools: ${READ_TOOLS.join(', ')}`);
  return [...head, '---', '', ...roleBody(profile, r), ''].join('\n');
}

/**
 * Gives the Codex subagent file of one role.
 * @param profile - The repo profile.
 * @param r - The role.
 * @returns The TOML text of the file.
 */
export function codexAgent(profile: Profile, r: Role): string {
  const head = [`name = ${JSON.stringify(AGENT_PREFIX + r.id)}`, `description = ${JSON.stringify(`Use for ${r.does}.`)}`];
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
 * Gives the subagent files of all roles of the repo, with paths relative to the repo root.
 * @param profile - The repo profile.
 * @returns The text of each file, by path.
 */
export function subagents(profile: Profile): Record<string, string> {
  return Object.fromEntries(roles(profile).map((r) => [`${AGENTS_DIR}/${AGENT_PREFIX}${r.id}.md`, subagent(profile, r)]));
}

/**
 * Gives the PI-Desktop subagent file of one role. PI-Desktop shares the file between all repos, so the file has no rule of one repo: `hk context` gives these rules.
 * The first model is the model of the subagent. PI-Desktop uses the next models when the first model fails or hits a rate limit.
 * @param profile - The repo profile.
 * @param r - The role.
 * @param models - The models of the role, best first. By default, the models that the plugins select.
 * @returns The text of the file.
 */
export function piSubagent(profile: Profile, r: Role, models: string[] = pluginModels(profile, r, 'pi')): string {
  const [first, ...fallback] = models;
  const head = [
    '---',
    `name: ${AGENT_PREFIX}${r.id}`,
    `description: hk role ${r.id}. Use for ${r.does}.`,
    ...(first ? [`model: ${first}`] : []),
    ...(fallback.length ? [`fallbackModels: [${fallback.join(', ')}]`] : []),
    `tools: [${(r.write.length ? WRITE_TOOLS : READ_TOOLS).join(', ')}]`,
    '---',
  ];
  const run = (args: string) => `\`hk ${args}\` (\`pnpm exec hk\` or \`npx hk\`, as the repo uses)`;
  const lines = [
    `You are the \`${r.id}\` role of hk. Your work: ${r.does}.`,
    '',
    `- Before you start, run: ${run(`context <paths> --role ${r.id}`)}. It gives the files that you can change and the rules of the repo. Follow each line.`,
    ...(r.write.length ? [`- Before you stop, run: ${run(`gate ${r.id}`)}. Correct each finding.`] : ['- Do not change files.']),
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
