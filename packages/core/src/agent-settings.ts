/** The reply style of the agents. `normal` gives no style rule. `ste`, `mumble` and `ultra` are the voices of mumble. `terse` is the mumble voice when mumble is installed. */
export type Voice = 'normal' | 'terse' | 'ste' | 'mumble' | 'ultra';

/** When hk asks the user before a tool call: `protected` for the protected files, `destructive` also for commands that remove data. */
export type AskLevel = 'protected' | 'destructive';

/** The settings of the coding agents in harness.json: shell commands, commits, pushes, reply style, approvals and reviews. */
export type AgentSettings = {
  shell: { allow: string[]; deny: string[] };
  commit: boolean;
  push: boolean;
  voice: Voice;
  ask: AskLevel;
  review: string[];
};

/** The agent settings when harness.json does not set them. */
export const DEFAULT_AGENTS: AgentSettings = { shell: { allow: [], deny: [] }, commit: true, push: true, voice: 'normal', ask: 'protected', review: [] };

/** The commands that remove data. With `ask: destructive`, hk asks the user before they run. */
export const DESTRUCTIVE = [/\brm\s+(-\w*[rRf]\w*\s+)+/, /\bgit\s+reset\s+--hard\b/, /\bgit\s+clean\b/, /\bgit\s+push\b.*(\s-f\b|--force)/, /\bgit\s+checkout\s+--\s/, /\bjj\s+abandon\b/];

/** The commands that push to a remote. */
export const PUSH = /\bgit\b[^|;&]*\bpush\b|\bjj\b[^|;&]*\bgit\s+push\b/;

/**
 * Merges the agent settings of harness.json on top of other agent settings.
 * @param file - The `agents` value of harness.json, or undefined.
 * @param base - The settings under harness.json. By default, the defaults.
 * @returns The complete agent settings.
 */
export function mergeAgentSettings(file?: Partial<AgentSettings>, base: AgentSettings = DEFAULT_AGENTS): AgentSettings {
  return { ...base, ...file, shell: { ...base.shell, ...file?.shell } };
}

/**
 * Splits a shell command into its simple commands at `&&`, `||`, `;`, `|` and line ends.
 * @param cmd - The shell command.
 * @returns The trimmed simple commands, without empty parts.
 */
export const shellParts = (cmd: string): string[] => cmd.split(/&&|\|\||[;|\n]/).map((s) => s.trim()).filter(Boolean);

/**
 * Tells if one simple command matches a pattern. In a pattern, `*` matches any text. The pattern must match the full command.
 * @param pattern - The pattern, for example `pnpm add *`.
 * @param part - The simple command.
 * @returns True when the command matches.
 */
export function matchesCommand(pattern: string, part: string): boolean {
  const re = pattern.trim().split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp(`^${re}$`).test(part.replace(/\s+/g, ' '));
}

const TERSE = 'Write short replies. Do not write filler words or polite phrases. Keep code, commands, paths and errors exact.';
const STE = 'Write the prose of each reply in ASD-STE100. Give the answer first. Do not write filler words. Keep code, commands, paths and errors exact.';

/**
 * Gives the voice rule when mumble does not give the voice.
 * @param voice - The voice of the agent settings.
 * @param mumble - True when mumble is installed.
 * @returns The rule lines: none for `normal` or when mumble is installed.
 */
export function voiceRules(voice: Voice, mumble: boolean): string[] {
  if (voice === 'normal' || mumble) return [];
  return [voice === 'ste' ? STE : TERSE];
}

/**
 * Gives the rules of the agent settings as instruction lines for the agents.
 * @param s - The agent settings.
 * @param hk - The hk command of the repo, for example `pnpm exec hk`.
 * @param mumble - True when mumble is installed. Then mumble gives the voice and hk gives no voice line.
 * @returns The lines, without a list marker. No line when a setting has its default value.
 */
export function agentRules(s: AgentSettings, hk: string, mumble = false): string[] {
  const list = (items: string[]) => items.map((i) => `\`${i}\``).join(', ');
  return [
    ...(s.shell.deny.length ? [`Do not run these commands: ${list(s.shell.deny)}.`] : []),
    ...(s.shell.allow.length ? [`hk asks the user before a command that is not one of these: ${list(s.shell.allow)}.`] : []),
    ...(s.commit ? [] : [`The user approves each commit: hk asks the user before \`${hk} commit\` runs.`]),
    ...(s.push ? [] : ['Do not push. The user pushes.']),
    ...(s.ask === 'destructive' ? ['hk asks the user before a command that removes data: `rm -r`, `git reset --hard`, `git clean`, a force push.'] : []),
    ...voiceRules(s.voice, mumble),
  ];
}
