import type { McpServer } from './discover-mcp.ts';

/** One known MCP server: how to recognize it, the roles that need it and the line for those roles. */
export type McpRoute = { id: string; match: RegExp; roles: string[] | 'all'; line: string };

/** The known MCP servers, matched by the name or by the command and arguments. */
export const MCP_ROUTES: readonly McpRoute[] = [
  { id: 'angular-cli', match: /angular-cli|@angular\/cli|\bng\b.*\bmcp\b/i, roles: ['angular-ui', 'migrator'], line: 'Call get_best_practices of the angular-cli MCP server before you write Angular code.' },
  { id: 'playwright', match: /playwright/i, roles: ['e2e-tester'], line: 'Use the playwright MCP server to look at the page in a browser before you write a selector.' },
  { id: 'figma', match: /figma/i, roles: ['designer', 'angular-ui'], line: 'Read the design with the figma MCP server before you write a template or a style.' },
  { id: 'nx', match: /nx-mcp|\bnx\b.*\bmcp\b/i, roles: 'all', line: 'Ask the nx MCP server for the project graph and the tasks before you guess them.' },
  { id: 'context7', match: /context7/i, roles: 'all', line: 'Get library docs with context7 before you use an API you do not know.' },
  { id: 'chrome-devtools', match: /chrome-devtools/i, roles: ['angular-ui', 'e2e-tester'], line: 'Use the chrome-devtools MCP server to check the page in a browser.' },
];

/** The roles that only get the list of the MCP servers that no route knows. */
export const MCP_LIST_ROLES = ['reviewer', 'explorer'];

/**
 * Finds the route of a server.
 * @param server - The discovered server.
 * @returns The route, or undefined when the server is not known.
 */
export function routeOf(server: McpServer): McpRoute | undefined {
  const text = [server.name, server.command ?? '', ...(server.args ?? []), server.url ?? ''].join(' ');
  return MCP_ROUTES.find((r) => r.match.test(server.name) || r.match.test(text));
}

const serves = (route: McpRoute, roleId: string): boolean => route.roles === 'all' || route.roles.includes(roleId);

/**
 * Gives the roles that a server serves.
 * @param server - The discovered server.
 * @returns The role ids, `all` for all roles, or the reviewer and explorer roles for an unknown server.
 */
export function serverRoles(server: McpServer): string[] | 'all' {
  return routeOf(server)?.roles ?? MCP_LIST_ROLES;
}

/**
 * Gives the servers that a role needs: the known servers that route to it.
 * @param servers - The discovered servers.
 * @param roleId - The role id.
 * @returns The servers for the role.
 */
export function serversFor(servers: McpServer[], roleId: string): McpServer[] {
  return servers.filter((s) => {
    const route = routeOf(s);
    return !!route && serves(route, roleId);
  });
}

/**
 * Gives the role lines about MCP servers. Only servers that exist give a line.
 * @param servers - The discovered servers.
 * @param roleId - The role id, or undefined for all roles.
 * @returns The lines: one for each known server of the role, and the list of unknown servers for the reviewer and explorer roles.
 */
export function mcpLines(servers: McpServer[], roleId?: string): string[] {
  const known = servers.flatMap((s) => {
    const route = routeOf(s);
    return route && (!roleId || serves(route, roleId)) ? [route.line] : [];
  });
  const unknown = servers.filter((s) => !routeOf(s)).map((s) => s.name);
  const list = unknown.length && (!roleId || MCP_LIST_ROLES.includes(roleId)) ? [`available MCP servers: ${unknown.join(', ')}`] : [];
  return [...new Set([...known, ...list])];
}
