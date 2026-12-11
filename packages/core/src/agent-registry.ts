import type { Profile } from './profile.ts';
import type { Role } from './roles.ts';
import { AGENT_PREFIX, ANTIGRAVITY_AGENTS_DIR, antigravityAgent, AGENTS_DIR, codexAgent, CODEX_AGENTS_DIR, PI_AGENTS_DIR, piSubagent, subagent } from './subagents.ts';

/** The coding agents that hk knows. */
export type AgentId = 'claude' | 'pi' | 'pi-desktop' | 'codex' | 'cursor' | 'antigravity';

/**
 * The subagent files of one coding agent: the folder (relative to the repo root, or absolute when all repos share it), the file extension,
 * `shared` when all repos share the folder so hk removes no file in it, and the writer of the file of one role.
 */
export interface SubagentFolder {
  dir: string;
  ext: string;
  shared: boolean;
  write: (profile: Profile, r: Role) => string;
}

/**
 * One coding agent that hk writes files for: its id, its hook config file relative to the repo root or null,
 * its settings file in the repo that hk writes the shell rules into or null, its subagent files or null,
 * and its id for `hk hook --agent` or null when the agent does not run the hk hook.
 */
export interface AgentEntry {
  id: AgentId;
  hookFile: string | null;
  settingsFile: string | null;
  subagents: SubagentFolder | null;
  hookAdapter: string | null;
}

/** The coding agents that hk writes files for. */
export const AGENTS: readonly AgentEntry[] = [
  { id: 'claude', hookFile: null, settingsFile: '.claude/settings.json', subagents: { dir: AGENTS_DIR, ext: '.md', shared: false, write: subagent }, hookAdapter: 'claude' },
  { id: 'pi', hookFile: null, settingsFile: null, subagents: null, hookAdapter: null },
  { id: 'pi-desktop', hookFile: null, settingsFile: null, subagents: { dir: PI_AGENTS_DIR, ext: '.md', shared: true, write: piSubagent }, hookAdapter: null },
  { id: 'codex', hookFile: '.codex/hooks.json', settingsFile: '.codex/rules/hk.rules', subagents: { dir: CODEX_AGENTS_DIR, ext: '.toml', shared: false, write: codexAgent }, hookAdapter: 'codex' },
  { id: 'cursor', hookFile: '.cursor/hooks.json', settingsFile: '.cursor/cli.json', subagents: null, hookAdapter: 'cursor' },
  { id: 'antigravity', hookFile: '.agents/hooks.json', settingsFile: null, subagents: { dir: ANTIGRAVITY_AGENTS_DIR, ext: '.md', shared: false, write: antigravityAgent }, hookAdapter: 'antigravity' },
];

/**
 * Gives the subagent folders in the repo: the folders that hk writes and cleans.
 * @returns The subagent folders that no other repo shares.
 */
export const repoSubagentFolders = (): SubagentFolder[] => AGENTS.flatMap((a) => (a.subagents && !a.subagents.shared ? [a.subagents] : []));

/**
 * Gives the path of the subagent file of one role.
 * @param folder - The subagent folder.
 * @param r - The role.
 * @returns The path of the file in the folder.
 */
export const subagentPath = (folder: SubagentFolder, r: Pick<Role, 'id'>): string => `${folder.dir}/${AGENT_PREFIX}${r.id}${folder.ext}`;
