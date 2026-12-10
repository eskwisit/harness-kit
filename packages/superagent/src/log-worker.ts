import { agentLine, logAgent, type AgentKind } from '@eskwisit/core';
import type { Ticket } from './store.ts';

/** The fields that one worker event can add to the agent activity log. */
export type WorkerFields = { model?: string; where?: string; attempt?: number; note?: string; costUsd?: number };

/**
 * Writes one event of an `hk run` worker to the agent activity log.
 * @param root - The repo root.
 * @param kind - The kind of the event.
 * @param t - The ticket of the worker.
 * @param fields - The other fields of the event.
 * @returns The line that shows the event.
 */
export function logWorker(root: string, kind: AgentKind, t: Ticket, fields: WorkerFields = {}): string {
  const defined = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined && v !== ''));
  const goal = kind === 'start' ? { goal: t.goal.split('\n')[0] } : {};
  const ev = logAgent(root, { kind, id: t.id, session: process.env['HK_SESSION'] || 'hk run', by: 'hk run', status: t.status, role: t.role, ...goal, ...defined });
  return agentLine(ev);
}
