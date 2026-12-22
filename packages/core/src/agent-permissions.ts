import type { AgentSettings } from './agent-settings.ts';
import type { OwnedSettings } from './owned-settings.ts';

/** The Claude Code settings file of the repo. */
export const CLAUDE_SETTINGS = '.claude/settings.json';

/** The Codex rules file that hk writes. hk owns the full file. */
export const CODEX_RULES = '.codex/rules/hk.rules';

/** The Cursor CLI permissions file of the repo. */
export const CURSOR_CLI = '.cursor/cli.json';

/** The command starts that remove data. With `ask: destructive`, the agent asks the user before they run. */
export const DESTRUCTIVE_STARTS = ['rm -r', 'rm -rf', 'rm -fr', 'git reset --hard', 'git clean', 'git push --force', 'git push -f', 'git checkout --'];

const PUSH_STARTS = ['git push'];

/** The command starts of hk. The native settings of the agents always allow them, so that the agents do not ask before an hk command. The hk hooks still ask before an hk command that needs the user. */
export const HK_STARTS = ['node_modules/.bin/hk', './node_modules/.bin/hk', 'pnpm hk', 'pnpm exec hk', 'npx hk', 'hk'];

/** The hk approval commands. The user approves each one: the agent cannot approve its own change. */
const HK_APPROVE = HK_STARTS.map((p) => `${p} approve`);

type Tier = 'allow' | 'deny' | 'ask';

/** The shell rules of the agent settings, by tier. A pattern can contain `*`. A start matches each command that begins with it. */
export type ShellTiers = { allow: string[]; allowStarts: string[]; deny: string[]; denyStarts: string[]; askStarts: string[] };

/**
 * Gives the shell rules of the agent settings that the native settings of the coding agents can hold.
 * @param s - The agent settings.
 * @param base - The command starts that the agents can run without a question, from `baseAllow`.
 * @returns The rules by tier.
 */
export const shellTiers = (s: AgentSettings, base: string[] = []): ShellTiers => ({
  allow: [...new Set([...s.shell.allow, ...HK_STARTS.flatMap((p) => [p, `${p} *`])])],
  allowStarts: base,
  deny: s.shell.deny,
  denyStarts: s.push ? [] : PUSH_STARTS,
  askStarts: [...HK_APPROVE, ...(s.ask === 'destructive' ? DESTRUCTIVE_STARTS : [])],
});

const bash = (p: string) => `Bash(${p})`;
const bashStart = (p: string) => [bash(p), bash(`${p} *`)];

/**
 * Gives the Claude Code permission entries of the shell rules.
 * @param t - The shell rules.
 * @returns The entries by tier, for example `Bash(pnpm add *)`.
 */
export const claudeEntries = (t: ShellTiers): Record<Tier, string[]> => ({
  allow: [...new Set([...t.allowStarts.flatMap(bashStart), ...t.allow.map(bash)])],
  deny: [...t.deny.map(bash), ...t.denyStarts.flatMap(bashStart)],
  ask: t.askStarts.flatMap(bashStart),
});

function cursorShell(pattern: string): string | null {
  const [base = '', ...rest] = pattern.trim().split(/\s+/);
  if (!base || base.includes('*')) return null;
  const args = rest.join(' ');
  return args && args !== '*' ? `Shell(${base}:${args})` : `Shell(${base})`;
}

/**
 * Gives the Cursor CLI permission entries of the shell rules. Cursor has no ask tier: the hk hooks ask.
 * @param t - The shell rules.
 * @returns The entries by tier, for example `Shell(pnpm:add *)`. A pattern with `*` in its first word has no entry.
 */
export function cursorEntries(t: ShellTiers): Record<Tier, string[]> {
  const shell = (list: string[]) => [...new Set(list.flatMap((p) => cursorShell(p) ?? []))];
  return { allow: shell([...t.allowStarts.map((p) => `${p}*`), ...t.allow]), deny: shell([...t.deny, ...t.denyStarts.map((p) => `${p}*`)]), ask: [] };
}

function prefix(pattern: string): string[] | null {
  const words = pattern.trim().split(/\s+/);
  const fixed = words.at(-1) === '*' ? words.slice(0, -1) : words;
  return fixed.length && !fixed.some((w) => w.includes('*')) ? fixed : null;
}

const CODEX_HEAD = '# hk sync writes this file from harness.json. Change harness.json.\n';

/**
 * Gives the Codex rules file of the shell rules. A Codex rule matches each command that begins with its words.
 * @param t - The shell rules.
 * @returns The text of the file, or null when there is no rule. A pattern with `*` before its last word has no rule.
 */
export function codexRules(t: ShellTiers): string | null {
  const rule = (decision: string) => (words: string[] | null) =>
    words ? [`prefix_rule(\n    pattern = ${JSON.stringify(words).replace(/","/g, '", "')},\n    decision = "${decision}",\n)\n`] : [];
  const rules = [
    ...new Set([
      ...[...t.allowStarts, ...t.allow].map(prefix).flatMap(rule('allow')),
      ...[...t.deny, ...t.denyStarts].map(prefix).flatMap(rule('forbidden')),
      ...t.askStarts.map(prefix).flatMap(rule('prompt')),
    ]),
  ];
  return rules.length ? [CODEX_HEAD, ...rules].join('\n') : null;
}

const parse = (text: string | null): Record<string, unknown> | null => {
  if (!text?.trim()) return {};
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/**
 * Puts the permission entries of hk into a JSON settings file. The entries of the user stay. The old entries of hk go.
 * @param current - The text of the file, or null.
 * @param add - The entries of hk by tier.
 * @param owned - The entries that hk wrote before.
 * @returns The new text, the same text when nothing changes, or null when the file is not valid JSON or hk has nothing to write.
 */
export function mergePermissions(current: string | null, add: Record<string, string[]>, owned: string[]): string | null {
  const file = parse(current);
  if (!file) return null;
  const old = (file['permissions'] ?? {}) as Record<string, unknown>;
  const ours = new Set([...owned, ...Object.values(add).flat()]);
  const perms: Record<string, unknown> = { ...old };
  for (const tier of new Set([...Object.keys(add), ...Object.keys(old)])) {
    const list = Array.isArray(old[tier]) ? (old[tier] as unknown[]) : [];
    if (!Array.isArray(old[tier]) && !add[tier]?.length) continue;
    const next = [...list.filter((e) => typeof e !== 'string' || !ours.has(e)), ...(add[tier] ?? [])];
    if (next.length || Array.isArray(old[tier])) perms[tier] = next;
  }
  if (JSON.stringify(perms) === JSON.stringify(old)) return current?.trim() ? current : null;
  return `${JSON.stringify({ ...file, permissions: perms }, null, 2)}\n`;
}

/**
 * Gives the native settings files of the coding agents that have one in the repo: Claude Code, Codex and Cursor.
 * Antigravity, Pi and PI-Desktop have no settings file in the repo: the hk hooks hold their rules.
 * @param s - The agent settings.
 * @param before - Gives the current text of a file, or null.
 * @param owned - The entries that hk wrote before, by file.
 * @param base - The command starts that the agents can run without a question, from `baseAllow`.
 * @returns The new text of each file, and the entries of hk in each JSON file.
 */
export function agentPermissions(s: AgentSettings, before: (rel: string) => string | null, owned: OwnedSettings, base: string[] = []): { files: Record<string, string>; entries: OwnedSettings } {
  const t = shellTiers(s, base);
  const json: Record<string, Record<Tier, string[]>> = { [CLAUDE_SETTINGS]: claudeEntries(t), [CURSOR_CLI]: cursorEntries(t) };
  const files: Record<string, string> = {};
  for (const [rel, add] of Object.entries(json)) {
    const text = mergePermissions(before(rel), add, owned[rel] ?? []);
    if (text !== null) files[rel] = text;
  }
  const codex = codexRules(t);
  if (codex !== null || before(CODEX_RULES) !== null) files[CODEX_RULES] = codex ?? CODEX_HEAD;
  return { files, entries: Object.fromEntries(Object.entries(json).map(([rel, add]) => [rel, Object.values(add).flat()])) };
}
