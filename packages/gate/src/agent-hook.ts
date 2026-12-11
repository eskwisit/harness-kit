import { agentEvents, agentFeed, agentLine, agentsOf, logAgent, newAgentEvents } from '@eskwisit/core';

/** The part of the hook input that the agent log uses. */
export type AgentHookInput = {
  hook_event_name?: string;
  session_id?: string;
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  tool_use_id?: string;
  tool_response?: unknown;
};

/** The tools that start a subagent. */
export const AGENT_TOOLS = new Set(['Task', 'Agent']);
const WATCH_TOOLS = new Set(['TaskWait', 'TaskList', 'TaskStop', 'TaskOutput']);
const BACKGROUND = /async_launched|background|delegationId|"state":\s*"running"/i;
const ALIAS = /(?:delegationId"?\s*[:=]\s*"?|\bDelegation\s+)([\w-]{6,})/;
const END_WORD = /\b(completed|succeeded|done|failed|error|stopped|cancell?ed)\b/i;

const text = (v: unknown): string => (typeof v === 'string' ? v : v === undefined ? '' : JSON.stringify(v));
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : undefined);
const sessionOf = (input: AgentHookInput) => input.session_id ?? 'default';
const byOf = (input: AgentHookInput) => process.env['HK_AGENT_BY'] || (sessionOf(input).startsWith('pi-') ? 'pi' : 'claude');
const endStatus = (word: string) => (/fail|error/i.test(word) ? 'failed' : /stop|cancel/i.test(word) ? 'stopped' : 'done');

/**
 * Writes the start of a subagent to the agent log when the tool call starts a subagent.
 * @param root - The repo root.
 * @param input - The PreToolUse hook input.
 * @returns The hook output with the line for the user, or null when the tool does not start a subagent.
 */
export function agentStart(root: string, input: AgentHookInput): object | null {
  if (!AGENT_TOOLS.has(input.tool_name ?? '')) return null;
  const t = input.tool_input ?? {};
  const goal = str(t['description']) ?? str(t['task']) ?? str(t['prompt']);
  const role = str(t['subagent_type']) ?? str(t['agent']);
  const ev = logAgent(root, { kind: 'start', id: input.tool_use_id ?? `T${Date.now()}`, session: sessionOf(input), by: byOf(input), status: 'running', role, goal, model: str(t['model']) });
  return { systemMessage: agentLine(ev) };
}

function closeByAlias(root: string, input: AgentHookInput, out: string): string[] {
  const running = agentsOf(agentEvents(root)).filter((a) => a.status === 'running' && a.alias && out.includes(a.alias));
  return running.flatMap((a) => {
    const word = END_WORD.exec(out.slice(out.indexOf(a.alias!), out.indexOf(a.alias!) + 400))?.[1];
    if (!word) return [];
    return [agentLine({ ...a, ...logAgent(root, { kind: 'end', id: a.id, session: sessionOf(input), by: a.by, status: endStatus(word) }) })];
  });
}

/**
 * Writes the end of a subagent to the agent log after a tool call: the end of a subagent tool, or a result of a tool that waits for background subagents.
 * @param root - The repo root.
 * @param input - The PostToolUse hook input.
 * @returns The lines for the user, one for each subagent that changed.
 */
export function agentEnd(root: string, input: AgentHookInput): string[] {
  const out = text(input.tool_response);
  if (WATCH_TOOLS.has(input.tool_name ?? '')) return closeByAlias(root, input, out);
  if (!AGENT_TOOLS.has(input.tool_name ?? '') || !input.tool_use_id) return [];
  const row = agentsOf(agentEvents(root)).find((a) => a.id === input.tool_use_id);
  const base = { id: input.tool_use_id, session: sessionOf(input), by: byOf(input) };
  const alias = ALIAS.exec(out)?.[1];
  const ev = BACKGROUND.test(out) ? logAgent(root, { ...base, kind: 'update', status: 'running', ...(alias ? { alias } : {}) }) : logAgent(root, { ...base, kind: 'end', status: 'done' });
  return [agentLine({ ...row, ...ev })];
}

/**
 * Gives the agent news for a session: the subagents of this session that changed in this tool call, and the new events of the other sessions.
 * @param root - The repo root.
 * @param input - The hook input.
 * @returns The text, or an empty string when there is no news.
 */
export function agentNews(root: string, input: AgentHookInput): string {
  const own = input.hook_event_name === 'PostToolUse' ? agentEnd(root, input) : [];
  const other = agentFeed(newAgentEvents(root, sessionOf(input)));
  return [own.length ? `Agents:\n${own.join('\n')}` : '', other].filter(Boolean).join('\n');
}

/**
 * Adds the agent news to a hook output as a message for the user.
 * @param out - The hook output, or null.
 * @param news - The agent news.
 * @returns The hook output, or null when there is no output and no news.
 */
export const withNews = (out: object | null, news: string): object | null => (news ? { ...out, systemMessage: news } : out);
