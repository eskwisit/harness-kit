import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { AgentSettings, AskLevel } from './agent-settings.ts';
import type { RunDefaults } from './profile.ts';

/** The settings of the user for all repos, under the values of harness.json: agent settings, worktree cleanup and hk run defaults. */
export type UserSettings = { agents?: Partial<AgentSettings>; worktrees?: { cleanup?: boolean }; run?: Partial<RunDefaults> };

/** The settings file of the hk plugin of PI-Desktop. The cogwheel of the plugin card writes it. */
export const DESKTOP_SETTINGS_FILE = join(homedir(), '.pi-desktop', 'plugins', 'data', 'eskwisit.hk', 'settings.json');

/** The ID of the hk plugin in Claude Code. Its `/config` rows write `pluginConfigs[CLAUDE_PLUGIN_ID].options` in the Claude settings file. */
export const CLAUDE_PLUGIN_ID = 'hk@harness-kit';

/** The files that hold the settings of the user: the PI-Desktop settings file and the Claude Code user settings file. */
export type UserSettingsFiles = { desktop?: string; claude?: string };

const ASK_LEVELS: AskLevel[] = ['protected', 'destructive'];

const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined);
const list = (v: unknown) => {
  const items = typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter(Boolean) : [];
  return items.length ? items : undefined;
};
const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 1 ? v : undefined);
const defined = <T extends object>(o: T): Partial<T> => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;

/**
 * Converts the flat values of the plugin settings to user settings. A value with a wrong type is ignored.
 * @param raw - The values: `commit`, `push`, `ask`, `shellAllow`, `shellDeny` (comma lists), `worktreeCleanup` and `parallel`.
 * @returns The user settings, with only the valid values.
 */
export function parseUserSettings(raw: Record<string, unknown>): UserSettings {
  const ask = ASK_LEVELS.find((a) => a === raw['ask']);
  const shell = defined({ allow: list(raw['shellAllow']), deny: list(raw['shellDeny']) });
  const agents = defined({ commit: bool(raw['commit']), push: bool(raw['push']), ask, ...(Object.keys(shell).length ? { shell } : {}) });
  return { agents: agents as Partial<AgentSettings>, worktrees: defined({ cleanup: bool(raw['worktreeCleanup']) }), run: defined({ parallel: count(raw['parallel']) }) };
}

const readJson = (file: string): Record<string, unknown> => {
  if (!existsSync(file)) return {};
  try {
    const value: unknown = JSON.parse(readFileSync(file, 'utf8'));
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

const claudeOptions = (file: string): Record<string, unknown> => {
  const configs = readJson(file)['pluginConfigs'] as Record<string, { options?: Record<string, unknown> }> | undefined;
  return configs?.[CLAUDE_PLUGIN_ID]?.options ?? {};
};

/**
 * Finds the files that hold the settings of the user.
 * @returns Only the `HK_USER_SETTINGS` file when it is set, else the PI-Desktop file and the Claude Code file.
 */
export function userSettingsFiles(): UserSettingsFiles {
  const override = process.env['HK_USER_SETTINGS'];
  if (override) return { desktop: override };
  return { desktop: DESKTOP_SETTINGS_FILE, claude: join(process.env['CLAUDE_CONFIG_DIR'] ?? join(homedir(), '.claude'), 'settings.json') };
}

/**
 * Reads the settings of the user from the plugin settings of Claude Code and of PI-Desktop. A PI-Desktop value wins over a Claude Code value.
 * @param files - The settings files. By default the files of `userSettingsFiles`.
 * @returns The user settings. Empty when the files are missing or not valid JSON.
 */
export function userSettings(files: UserSettingsFiles = userSettingsFiles()): UserSettings {
  const claude = files.claude ? claudeOptions(files.claude) : {};
  const desktop = files.desktop ? readJson(files.desktop) : {};
  return parseUserSettings({ ...claude, ...desktop });
}
