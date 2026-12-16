import { parseArgs } from 'node:util';
import type { Command } from '../command-context.ts';
import { discoverMcp } from './discover-mcp.ts';
import { serverRoles } from './route.ts';

/** The `hk mcp` command: lists the MCP servers that the coding agents have, and the roles that each server serves. `--json` prints JSON. */
export const mcpCommand: Command = (args, ctx) => {
  const { values } = parseArgs({ args, options: { json: { type: 'boolean' } } });
  const root = ctx.root();
  const rows = discoverMcp(root).map((s) => ({ ...s, roles: serverRoles(s) }));
  if (values.json) ctx.out(JSON.stringify(rows, null, 2));
  else if (!rows.length) ctx.out('no MCP servers found');
  else for (const s of rows) ctx.out(`${s.name}: ${s.agent}, ${s.scope}, ${s.transport}, roles ${s.roles === 'all' ? 'all' : s.roles.join(', ')}`);
  return 0;
};
