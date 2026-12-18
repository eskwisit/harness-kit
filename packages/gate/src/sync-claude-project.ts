import { realpathSync } from 'node:fs';
import { claudeDirectories, git, sessionsOn, syncClaudeLocal, type Profile } from '@eskwisit/core';

const commonDir = (dir: string): string => git(dir, ['rev-parse', '--path-format=absolute', '--git-common-dir']);

/**
 * Writes the local Claude Code settings into the project folder of Claude Code when it is another checkout of the same repo, for example a worktree of Claude Code.
 * hk sync writes them only into the main checkout, but Claude Code reads the local settings of its project folder.
 * @param main - The profile of the main checkout.
 * @param project - The project folder of Claude Code: `CLAUDE_PROJECT_DIR`.
 * @returns True when hk changed the file.
 */
export function syncClaudeProject(main: Profile, project: string | undefined = process.env['CLAUDE_PROJECT_DIR']): boolean {
  if (!project) return false;
  try {
    const top = git(project, ['rev-parse', '--show-toplevel']);
    if (top === realpathSync(main.root) || commonDir(top) !== commonDir(main.root)) return false;
    return syncClaudeLocal(top, claudeDirectories(main.root, sessionsOn(main)));
  } catch {
    return false;
  }
}
