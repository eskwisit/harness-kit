import type { Agent, AgentEvent } from './agent-log.ts';

const DONE = new Set(['done', 'proved', 'landed']);
const FAILED = new Set(['failed', 'conflict', 'stopped']);

/** The time after which a running agent shows as stale, in milliseconds. */
export const STALE_MS = 2 * 60 * 60 * 1000;

/** The age after which a finished agent is old, in milliseconds. */
export const RECENT_MS = 60 * 60 * 1000;

/**
 * Splits the agents into the agents to show and the number of old runs to hide.
 * A running agent is shown until it is stale. A finished agent is shown for one hour after its last update.
 * @param agents - The agents.
 * @param now - The time now, in milliseconds.
 * @param all - True to show every agent.
 * @returns The agents to show and the number of hidden agents.
 */
export function visibleAgents(agents: Agent[], now: number, all: boolean): { shown: Agent[]; hidden: number } {
  if (all) return { shown: agents, hidden: 0 };
  const shown = agents.filter((a) => now - Date.parse(a.updated) <= (a.status === 'running' ? STALE_MS : RECENT_MS));
  return { shown, hidden: agents.length - shown.length };
}

/**
 * Gives a short id for the display. A long id, for example a tool call id, keeps its last 6 characters.
 * @param id - The agent id.
 * @returns The short id.
 */
export const shortId = (id: string): string => (id.length > 10 ? `…${id.slice(-6)}` : id);

/**
 * Gives the sign of a status.
 * @param status - The agent status.
 * @param attempt - The attempt number.
 * @returns One character.
 */
export function statusSign(status: string, attempt = 1): string {
  if (DONE.has(status)) return '✔';
  if (FAILED.has(status)) return '✖';
  if (status === 'blocked' || status === 'merging') return '⏸';
  return attempt > 1 ? '↻' : '▶';
}

const cut = (text: string | undefined, max: number) => {
  const one = (text ?? '').split('\n')[0]!.trim();
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
};

/**
 * Gives one line for one event or agent: the sign, the id, the role, the model, the status, the place, the cost, the note and the goal.
 * @param a - The event or agent.
 * @returns The line, at most approximately 200 characters.
 */
export function agentLine(a: Agent | AgentEvent): string {
  const head = [statusSign(a.status, a.attempt), shortId(a.id), a.role ?? 'agent', a.model ? `(${a.model})` : '', a.status, a.attempt && a.attempt > 1 ? `#${a.attempt}` : ''];
  const tail = [a.where ? `@ ${a.where}` : '', a.costUsd ? `$${a.costUsd.toFixed(3)}` : ''];
  const note = a.note ? `: ${cut(a.note, 80)}` : '';
  const goal = a.goal ? ` · ${cut(a.goal, 90)}` : '';
  return `${[...head, ...tail].filter(Boolean).join(' ')}${note}${goal}`;
}

/**
 * Gives the time from the start of an agent to its end, or to now when it runs.
 * @param a - The agent.
 * @param now - The time now, in milliseconds.
 * @returns The time as text, for example `2m05s`.
 */
export function elapsed(a: Agent, now: number): string {
  const end = a.status === 'running' ? now : Date.parse(a.updated);
  const s = Math.max(0, Math.round((end - Date.parse(a.started)) / 1000));
  return s >= 60 ? `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s` : `${s}s`;
}

/**
 * Gives the table of the agents: one row for each agent, with the running agents first.
 * @param agents - The agents.
 * @param now - The time now, in milliseconds.
 * @returns The lines of the table, or one line when there is no agent.
 */
export function agentsTable(agents: Agent[], now: number): string[] {
  if (!agents.length) return ['no agents'];
  const status = (a: Agent) => (a.status === 'running' && now - Date.parse(a.updated) > STALE_MS ? 'stale' : a.status);
  const sorted = [...agents].sort((x, y) => Number(y.status === 'running') - Number(x.status === 'running') || y.started.localeCompare(x.started));
  const rows = sorted.map((a) => [`${statusSign(a.status, a.attempt)} ${shortId(a.id)}`, a.role ?? '-', a.model ?? '-', status(a), elapsed(a, now), a.by, cut(a.goal, 70)]);
  const all = [['  ID', 'ROLE', 'MODEL', 'STATUS', 'TIME', 'BY', 'GOAL'], ...rows];
  const width = all[0]!.map((_, i) => Math.max(...all.map((r) => r[i]!.length)));
  return all.map((r) => r.map((c, i) => (i === r.length - 1 ? c : c.padEnd(width[i]!))).join('  ').trimEnd());
}

/**
 * Gives the new agent events as text for a session.
 * @param events - The new events, oldest first.
 * @returns The text, or an empty string when there is no event.
 */
export function agentFeed(events: AgentEvent[]): string {
  return events.length ? `Agents:\n${events.map(agentLine).join('\n')}` : '';
}
