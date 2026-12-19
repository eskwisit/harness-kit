import { existsSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { baseAllow, CLAUDE_SETTINGS, claudeDirectories, claudeEntries, git, sessionsOn, shellTiers, syncClaudeLocal, type Profile } from '@eskwisit/core';

const commonDir = (dir: string): string => git(dir, ['rev-parse', '--path-format=absolute', '--git-common-dir']);

/**
 * Writes the local Claude Code settings into the project folder of Claude Code when it is another checkout of the same repo, for example a worktree of Claude Code.
 * hk sync writes them only into the main checkout, but Claude Code reads the settings of its project folder.
 * When the project folder does not have the shared settings file of hk sync, the local file also gets the permission entries of hk, so that the agent does not ask before each hk command.
 * @param main - The profile of the main checkout.
 * @param project - The project folder of Claude Code: `CLAUDE_PROJECT_DIR`.
 * @returns True when hk changed the file.
 */
export function syncClaudeProject(main: Profile, project: string | undefined = process.env['CLAUDE_PROJECT_DIR']): boolean {
  if (!project) return false;
  try {
    const top = git(project, ['rev-parse', '--show-toplevel']);
    if (top === realpathSync(main.root) || commonDir(top) !== commonDir(main.root)) return false;
    const entries = existsSync(join(top, CLAUDE_SETTINGS)) ? {} : claudeEntries(shellTiers(main.agents, baseAllow(main)));
    return syncClaudeLocal(top, claudeDirectories(main.root, sessionsOn(main)), entries);
  } catch {
    return false;
  }
}
