import type { Profile } from '../profile.ts';
import { discoverMcp } from './discover-mcp.ts';
import { mcpLines } from './route.ts';

/**
 * Gives the MCP role lines of a repo. A profile with `mcp: false` gives none.
 * @param profile - The repo profile.
 * @param roleId - The role id, or undefined for all roles.
 * @param user - true to read the MCP configs of the user too. false reads the project files only, so a file in git does not change from user to user.
 * @returns The lines, only for the servers that exist.
 */
export function profileMcpLines(profile: Pick<Profile, 'root' | 'mcp'>, roleId: string | undefined, user: boolean): string[] {
  return profile.mcp === false ? [] : mcpLines(discoverMcp(profile.root, user ? undefined : null), roleId);
}
