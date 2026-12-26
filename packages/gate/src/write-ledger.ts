import { appendFileSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { AGENT_PREFIX, git, hashFiles } from '@eskwisit/core';
import { agentKey, type AgentInput } from './agent-key.ts';
import { contextRoles } from './context-guard.ts';
import { filePaths, relPath } from './paths.ts';
import { WRITE_TOOLS } from './tool-sets.ts';

/** One line of the write ledger: an agent took a role, or an agent wrote a file and left it with this content hash. */
export type WorkEvent = { at: number; agent: string; role?: string; path?: string; hash?: string | null };

const DAY_MS = 24 * 60 * 60 * 1000;
const KEEP_DAYS = 2;
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);

/**
 * Gives the folder of the write ledger, under the git dir of the worktree, so that each checkout has its own ledger. It has one file for each day.
 * @param root - The root of the checkout.
 * @returns The absolute path of the folder.
 */
export const ledgerDir = (root: string): string => join(git(root, ['rev-parse', '--path-format=absolute', '--git-dir']), 'hk', 'writes');

/**
 * Takes the prefix of hk from the name of a subagent.
 * @param name - The name of a subagent or a role.
 * @returns The role id.
 */
export const roleId = (name: string): string => (name.startsWith(AGENT_PREFIX) ? name.slice(AGENT_PREFIX.length) : name);

function eventsOf(root: string, input: AgentInput, now: number): WorkEvent[] {
  const key = agentKey(input);
  if (!key) return [];
  const who = { at: now, agent: `${key.session}/${key.agent}` };
  const typed = input.agent_type?.startsWith(AGENT_PREFIX) ? roleId(input.agent_type) : undefined;
  if (input.tool_name === 'Bash') return contextRoles(String(input.tool_input?.['command'] ?? '')).map((role) => ({ ...who, role }));
  if (!WRITE_TOOLS.has(input.tool_name ?? '')) return [];
  const paths = filePaths(input.tool_input).flatMap((f) => relPath(root, f) ?? []);
  const hashes = hashFiles(root, paths);
  return paths.map((path) => ({ ...who, ...(typed ? { role: typed } : {}), path, hash: hashes.get(path) ?? null }));
}

function append(root: string, events: WorkEvent[], now: number): void {
  const dir = ledgerDir(root);
  mkdirSync(dir, { recursive: true });
  appendFileSync(join(dir, `${dayOf(now)}.jsonl`), events.map((e) => `${JSON.stringify(e)}\n`).join(''));
  const oldest = `${dayOf(now - KEEP_DAYS * DAY_MS)}.jsonl`;
  for (const name of readdirSync(dir).filter((n) => n < oldest)) rmSync(join(dir, name), { force: true });
}

/**
 * Records in the write ledger what a finished tool call tells about its agent: the files that an edit tool wrote, or the role of `hk context --role`.
 * It never fails: a file without a record has no known owner.
 * @param root - The root of the checkout.
 * @param input - The PostToolUse hook input.
 * @param now - The time now, in milliseconds.
 */
export function recordWork(root: string, input: AgentInput, now: number = Date.now()): void {
  try {
    const events = eventsOf(root, input, now);
    if (events.length) append(root, events, now);
  } catch {
    return;
  }
}

const parse = (line: string): WorkEvent[] => {
  try {
    return line ? [JSON.parse(line) as WorkEvent] : [];
  } catch {
    return [];
  }
};

/**
 * Reads the write ledger of a checkout, oldest day first.
 * @param root - The root of the checkout.
 * @returns The events. It is empty when there is no ledger or hk cannot read it.
 */
export function workEvents(root: string): WorkEvent[] {
  try {
    const dir = ledgerDir(root);
    return readdirSync(dir).sort().flatMap((name) => readFileSync(join(dir, name), 'utf8').split('\n').flatMap(parse));
  } catch {
    return [];
  }
}
