/** One `[mcp_servers.<name>]` table of a Codex config: the fields that hk keeps. The env values are never kept. */
export type TomlServer = { command?: string; args?: string[]; url?: string; envKeys: string[] };

const TABLE = /^\[\s*mcp_servers\.(?:"([^"]+)"|([^\s.\]]+))(?:\.([A-Za-z_]+))?\s*\]$/;

const strings = (text: string): string[] => [...text.matchAll(/"((?:[^"\\]|\\.)*)"|'([^']*)'/g)].map((m) => m[1] ?? m[2] ?? '');

const depth = (text: string): number => [...text].reduce((n, c) => n + (c === '[' || c === '{' ? 1 : c === ']' || c === '}' ? -1 : 0), 0);

function logicalLines(text: string): string[] {
  const out: string[] = [];
  let pending = '';
  for (const raw of text.split(/\r?\n/)) {
    const line = pending ? `${pending} ${raw.trim()}` : raw.trim();
    if (!pending && (line.startsWith('#') || !line)) continue;
    const eq = line.indexOf('=');
    const open = eq > 0 && !line.startsWith('[') ? depth(line.slice(eq + 1).replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '')) > 0 : false;
    if (open) pending = line;
    else {
      pending = '';
      out.push(line);
    }
  }
  return out;
}

function assign(server: TomlServer, table: string | undefined, key: string, value: string): void {
  if (table === 'env' || table === 'env_vars') {
    server.envKeys.push(key);
    return;
  }
  if (table) return;
  if (key === 'command') server.command = strings(value)[0];
  else if (key === 'url') server.url = strings(value)[0];
  else if (key === 'args') server.args = strings(value);
  else if (key === 'env') server.envKeys.push(...[...value.matchAll(/([A-Za-z_][A-Za-z0-9_]*)\s*=/g)].map((m) => m[1] ?? ''));
  else if (key === 'env_vars') server.envKeys.push(...strings(value));
}

/**
 * Reads the `[mcp_servers.<name>]` tables of a Codex config.toml. It reads nothing else and keeps no env value.
 * @param text - The TOML text.
 * @returns The servers by name.
 */
export function readMcpToml(text: string): Record<string, TomlServer> {
  const servers: Record<string, TomlServer> = {};
  let current: { server: TomlServer; table: string | undefined } | null = null;
  for (const line of logicalLines(text)) {
    const head = TABLE.exec(line);
    if (head) {
      const name = head[1] ?? head[2] ?? '';
      current = { server: (servers[name] ??= { envKeys: [] }), table: head[3] };
    } else if (line.startsWith('[')) current = null;
    else if (current) {
      const eq = line.indexOf('=');
      if (eq > 0) assign(current.server, current.table, line.slice(0, eq).trim().replace(/^["']|["']$/g, ''), line.slice(eq + 1).trim());
    }
  }
  return servers;
}
