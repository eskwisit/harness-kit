import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { git } from './git.ts';

/** The kind of one event: `start` makes a new row, `update` and `end` change it. */
export type AgentKind = 'start' | 'update' | 'end';

/** One event of the agent activity log. `root` is the checkout where the agent started. The later events of one id change the fields that they give. */
export type AgentEvent = {
  at: string;
  kind: AgentKind;
  id: string;
  session: string;
  by: string;
  status: string;
  role?: string;
  model?: string;
  goal?: string;
  where?: string;
  root?: string;
  attempt?: number;
  note?: string;
  costUsd?: number;
  alias?: string;
};

/** One agent: the fields of all its events, the time of its first event and the time of its last event. */
export type Agent = Omit<AgentEvent, 'at' | 'kind'> & { started: string; updated: string };

/** The input of logAgent: an event without its time. */
export type AgentInput = Omit<AgentEvent, 'at'> & { at?: string };

/**
 * Gives the file of the agent activity log. All the worktrees of a repo share one file.
 * @param root - A worktree root.
 * @returns The path of `.git/hk/agents.jsonl`.
 */
export const agentsFile = (root: string): string => join(git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']), 'hk', 'agents.jsonl');

const cursorFile = (root: string, reader: string) => join(dirname(agentsFile(root)), 'agent-cursors', reader.replace(/[^\w.-]/g, '_'));

/**
 * Adds one event to the agent activity log.
 * @param root - A worktree root.
 * @param input - The event. The time is now when the input has no time.
 * @returns The event as written.
 */
export function logAgent(root: string, input: AgentInput): AgentEvent {
  const ev: AgentEvent = { ...(input.kind === 'start' ? { root } : {}), ...input, at: input.at ?? new Date().toISOString() };
  const file = agentsFile(root);
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify(ev)}\n`);
  return ev;
}

/**
 * Reads all the events of the agent activity log, oldest first.
 * @param root - A worktree root.
 * @returns The events. A line that is not JSON is ignored.
 */
export function agentEvents(root: string): AgentEvent[] {
  const file = agentsFile(root);
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .split('\n')
    .flatMap((l) => {
      try {
        return l ? [JSON.parse(l) as AgentEvent] : [];
      } catch {
        return [];
      }
    });
}

/**
 * Puts the events of each agent together. An event finds its agent by the id or by the alias of the agent.
 * @param events - The events, oldest first.
 * @returns The agents, in the order of their start.
 */
export function agentsOf(events: AgentEvent[]): Agent[] {
  const rows = new Map<string, Agent>();
  const alias = new Map<string, string>();
  for (const { at, kind, ...ev } of events) {
    const key = rows.has(ev.id) || kind === 'start' ? ev.id : (alias.get(ev.id) ?? ev.id);
    const old = kind === 'start' ? undefined : rows.get(key);
    if (kind === 'start') rows.delete(key);
    rows.set(key, { ...old, ...ev, id: key, started: old?.started ?? at, updated: at });
    if (ev.alias) alias.set(ev.alias, key);
  }
  return [...rows.values()];
}

/**
 * Gives the events that a reader did not see, and marks them as seen. The events of the reader itself are not given.
 * The first call of a reader gives no event: it marks all the old events as seen.
 * @param root - A worktree root.
 * @param reader - The session name of the reader.
 * @param max - The maximum number of events.
 * @returns The new events, oldest first.
 */
export function newAgentEvents(root: string, reader: string, max = 8): AgentEvent[] {
  const all = agentEvents(root);
  const file = cursorFile(root, reader);
  const cursor = existsSync(file) ? Number(readFileSync(file, 'utf8')) || 0 : all.length;
  const fresh = all.slice(cursor).filter((e) => e.session !== reader);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, String(all.length));
  return fresh.slice(-max);
}
