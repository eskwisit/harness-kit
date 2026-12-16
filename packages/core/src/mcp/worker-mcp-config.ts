import type { McpServer } from './discover-mcp.ts';

/**
 * Makes the MCP config of one worker in the format of the Claude Code `--mcp-config` flag.
 * Each env variable is a reference to the variable of the same name, so the file has no secret value.
 * @param servers - The servers for the role.
 * @returns The config object.
 */
export function workerMcpConfig(servers: McpServer[]): { mcpServers: Record<string, Record<string, unknown>> } {
  const entries = servers.map((s) => {
    const env = Object.fromEntries(s.envKeys.map((k) => [k, `\${${k}}`]));
    const base = s.transport === 'http' ? { type: 'http', url: s.url } : { command: s.command, ...(s.args ? { args: s.args } : {}) };
    return [s.name, { ...base, ...(s.envKeys.length && s.transport === 'stdio' ? { env } : {}) }] as const;
  });
  return { mcpServers: Object.fromEntries(entries) };
}
