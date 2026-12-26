import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hookDir, SESSION_IDLE_MS } from '@eskwisit/core';
import { agentKey, type AgentInput } from './agent-key.ts';

/** The time after which hk shows a gotcha again to an agent whose host does not tell hk about a context compaction: 2 hours. */
export const GOTCHA_REPEAT_MS = 2 * 60 * 60 * 1000;

const SUFFIX = '.seen';
const claimed: string[] = [];

const sessionDir = (session: string) => join(hookDir(), `${session}${SUFFIX}`);

const tellsCompaction = (input: AgentInput) => !input.agent_id && !process.env['HK_AGENT_BY'] && !input.session_id?.startsWith('pi-');

function sweep(now: number): void {
  for (const name of readdirSync(hookDir()).filter((n) => n.endsWith(SUFFIX))) {
    const dir = join(hookDir(), name);
    try {
      const last = Math.max(...[dir, ...readdirSync(dir).map((n) => join(dir, n))].map((p) => statSync(p).mtimeMs));
      if (now - last > SESSION_IDLE_MS) rmSync(dir, { recursive: true, force: true });
    } catch {
      continue;
    }
  }
}

function openDir(session: string, agent: string, now: number): string {
  const dir = join(sessionDir(session), agent);
  if (mkdirSync(dir, { recursive: true, mode: 0o700 })) sweep(now);
  return dir;
}

function expired(file: string, now: number): boolean {
  if (now - statSync(file).mtimeMs <= GOTCHA_REPEAT_MS) return false;
  utimesSync(file, new Date(now), new Date(now));
  return true;
}

/**
 * Marks a gotcha as shown to one agent. The mark is a file with the hash of the gotcha text as its name, so a changed gotcha is new.
 * Only one of some parallel hook processes can make the file. Each error of the state shows the gotcha.
 * @param input - The hook input. It gives the session and the subagent.
 * @param line - The gotcha text.
 * @param now - The time now, in milliseconds.
 * @returns True when hk must show the gotcha.
 */
export function claimGotcha(input: AgentInput, line: string, now: number = Date.now()): boolean {
  const key = agentKey(input);
  if (!key) return true;
  let file = '';
  try {
    file = join(openDir(key.session, key.agent, now), createHash('sha256').update(line).digest('hex').slice(0, 32));
    writeFileSync(file, '', { flag: 'wx' });
    utimesSync(file, new Date(now), new Date(now));
  } catch (e) {
    try {
      if ((e as NodeJS.ErrnoException).code === 'EEXIST' && file && statSync(file).isFile() && (tellsCompaction(input) || !expired(file, now))) return false;
    } catch {
      return true;
    }
  }
  if (file) claimed.push(file);
  return true;
}

/** Removes the marks that this process made, because its hook output did not reach the agent. */
export function releaseGotchas(): void {
  for (const file of claimed.splice(0)) rmSync(file, { force: true });
}

const COMPACT_EVENTS = new Set(['precompact', 'postcompact']);
const COMPACT_SOURCES = new Set(['compact', 'clear']);

/**
 * Forgets the gotchas shown to an agent when a hook event tells that its context was compacted or cleared: PreCompact, PostCompact, or SessionStart with the source `compact` or `clear`.
 * @param raw - The hook data as the coding agent sends it.
 * @returns True when the event is such an event.
 */
export function resetGotchas(raw: Record<string, unknown>): boolean {
  const event = String(raw['hook_event_name'] ?? '').toLowerCase();
  if (!COMPACT_EVENTS.has(event) && !(event === 'sessionstart' && COMPACT_SOURCES.has(String(raw['source'])))) return false;
  const session = raw['conversation_id'] ?? raw['session_id'];
  const key = agentKey({ ...raw, ...(session ? { session_id: String(session) } : {}) });
  if (key) rmSync(join(sessionDir(key.session), key.agent), { recursive: true, force: true });
  return true;
}

/**
 * Removes the marks of all the agents of an ended session. It never fails.
 * @param session - The session id.
 * @returns The folder in a list, or an empty list when there was none.
 */
export function endGotchas(session: string): string[] {
  const dir = sessionDir(agentKey({ session_id: session })?.session ?? 'default');
  try {
    statSync(dir);
    rmSync(dir, { recursive: true, force: true });
    return [dir];
  } catch {
    return [];
  }
}
