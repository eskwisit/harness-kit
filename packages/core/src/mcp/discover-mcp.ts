import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { AgentId } from '../agent-registry.ts';
import { readMcpToml } from './read-mcp-toml.ts';

/** One MCP server that a coding agent has configured. It has the names of its env variables and never their values. */
export type McpServer = {
  name: string;
  agent: AgentId;
  scope: 'project' | 'user';
  transport: 'stdio' | 'http';
  command?: string;
  args?: string[];
  url?: string;
  envKeys: string[];
};

type Raw = { command?: unknown; args?: unknown; url?: unknown; serverUrl?: unknown; httpUrl?: unknown; env?: unknown };
type Source = { agent: AgentId; scope: McpServer['scope']; file: string; read: (text: string, root: string) => Record<string, Raw> };

const object = (v: unknown): Record<string, Raw> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, Raw>) : {});

const json = (text: string): Record<string, unknown> => object(JSON.parse(text)) as Record<string, unknown>;

const mcpServers = (text: string): Record<string, Raw> => object(json(text)['mcpServers']);

const claudeUser = (text: string, root: string): Record<string, Raw> => {
  const project = object(json(text)['projects'])[root] as unknown as Record<string, unknown> | undefined;
  return { ...mcpServers(text), ...object(project?.['mcpServers']) };
};

const codex = (text: string): Record<string, Raw> => Object.fromEntries(Object.entries(readMcpToml(text)).map(([n, s]) => [n, { ...s, env: Object.fromEntries(s.envKeys.map((k) => [k, ''])) }]));

const sources = (root: string, home: string): Source[] => [
  { agent: 'claude', scope: 'project', file: join(root, '.mcp.json'), read: mcpServers },
  { agent: 'codex', scope: 'project', file: join(root, '.codex', 'config.toml'), read: codex },
  { agent: 'cursor', scope: 'project', file: join(root, '.cursor', 'mcp.json'), read: mcpServers },
  { agent: 'pi', scope: 'project', file: join(root, '.pi', 'mcp.json'), read: mcpServers },
  { agent: 'claude', scope: 'user', file: join(home, '.claude.json'), read: claudeUser },
  { agent: 'codex', scope: 'user', file: join(home, '.codex', 'config.toml'), read: codex },
  { agent: 'cursor', scope: 'user', file: join(home, '.cursor', 'mcp.json'), read: mcpServers },
  { agent: 'antigravity', scope: 'user', file: join(home, '.gemini', 'antigravity', 'mcp_config.json'), read: mcpServers },
  { agent: 'pi', scope: 'user', file: join(home, '.pi', 'agent', 'mcp.json'), read: mcpServers },
];

function toServer(name: string, raw: Raw, s: Source): McpServer {
  const url = [raw.url, raw.serverUrl, raw.httpUrl].find((u) => typeof u === 'string') as string | undefined;
  const args = Array.isArray(raw.args) ? raw.args.filter((a): a is string => typeof a === 'string') : undefined;
  const command = typeof raw.command === 'string' ? raw.command : undefined;
  const envKeys = Object.keys(object(raw.env));
  const base = { name, agent: s.agent, scope: s.scope, envKeys };
  return command || !url ? { ...base, transport: 'stdio', ...(command ? { command } : {}), ...(args ? { args } : {}) } : { ...base, transport: 'http', url };
}

function fromSource(s: Source, root: string): McpServer[] {
  try {
    if (!existsSync(s.file)) return [];
    return Object.entries(s.read(readFileSync(s.file, 'utf8'), root)).map(([name, raw]) => toServer(name, raw ?? {}, s));
  } catch {
    return [];
  }
}

/**
 * Finds the MCP servers that the coding agents of the user already have. It only reads, and silently skips a file that is missing or not valid.
 * It keeps the names of the env variables, never their values, and no header.
 * @param root - The repo root: its project files are read first.
 * @param home - The home folder of the user. By default the real home folder. With null, only the project files are read.
 * @returns The servers, project level first. A name that appears more than once keeps the first server, so the project wins.
 */
export function discoverMcp(root: string, home: string | null = homedir()): McpServer[] {
  const seen = new Set<string>();
  return sources(root, home ?? '')
    .filter((s) => home !== null || s.scope === 'project')
    .flatMap((s) => fromSource(s, root))
    .filter((s) => !seen.has(s.name) && !!seen.add(s.name));
}
