import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { discoverMcp, serversFor, workerMcpConfig, type Profile } from '@eskwisit/core';
import type { Host } from './host.ts';
import { hkDir } from './store.ts';

/**
 * Writes the MCP config of one worker: only the servers that its role needs, in the hk state folder of the repo.
 * @param host - The agent CLI. Only Claude workers get MCP servers.
 * @param profile - The repo profile. `mcp: false` gives no servers.
 * @param roleId - The role of the worker.
 * @param ticketId - The ticket id, for the file name.
 * @param home - The home folder to read the user MCP configs from. By default the real home folder.
 * @returns The path of the config file, or undefined when the worker gets no MCP server.
 */
export function workerMcp(host: Host, profile: Profile, roleId: string, ticketId: string, home?: string): string | undefined {
  if (host !== 'claude' || profile.mcp === false) return undefined;
  const servers = serversFor(discoverMcp(profile.root, home), roleId);
  if (!servers.length) return undefined;
  const dir = join(hkDir(profile.root), 'mcp');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${ticketId}.json`);
  writeFileSync(file, `${JSON.stringify(workerMcpConfig(servers), null, 2)}\n`);
  return file;
}
