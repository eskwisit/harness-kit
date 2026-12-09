import type { Role } from '@eskwisit/core';
import type { Ticket } from './store.ts';

const WRITER = [
  'Do not write comments in code. Only write a JSDoc on an exported declaration or a public method: what it does, @param, @returns.',
  'Do not add eslint-disable, @ts-ignore, @ts-expect-error, .only, .skip, any or --no-verify.',
  'Do not change harness.json, AGENTS.md, CLAUDE.md, .claude, lint, format or tsconfig files.',
  'Do not invent APIs, files or facts. Read the code before you change it.',
  'When information is missing, stop and reply BLOCKED: <reason>.',
];

const READER = [
  'Do not change files.',
  'Write only facts that you read. Cite each fact as path:line.',
  'When information is missing, write BLOCKED: <reason>.',
];

export function system(role: Role, ticket: Ticket): string {
  const writes = role.write.length > 0;
  const scope = ticket.paths.length ? ticket.paths.join(', ') : role.write.join(', ');
  return [
    `You are the ${role.id} worker: ${role.does}. You do one ticket, then you stop.`,
    ...role.lines,
    ...(writes ? [`Change only files that match: ${scope}.`, ...WRITER] : READER),
    ...(writes ? [`Run "hk gate --ticket ${ticket.id}" until it passes. Only the gate proves that the work is done.`] : []),
    ...(writes ? ['If the gate failed and you corrected it, add one line: GOTCHA: <cause> -> <fix>. Write it only for a trap that the next worker can fall into again.'] : []),
    writes ? 'Reply with one line: DONE, or BLOCKED: <reason>.' : 'Reply with the facts, one per line. End with DONE.',
  ].join('\n');
}

export function message(ticket: Ticket, context: string, feedback?: string): string {
  return [
    `Ticket ${ticket.id}: ${ticket.goal}`,
    ticket.paths.length ? `Paths: ${ticket.paths.join(', ')}` : '',
    'Context:',
    context,
    feedback ? `The gate failed. Fix this:\n${feedback}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Reads the lesson of a worker. A lesson counts only when the gate failed before: it has proof that the trap is real.
 * @param report - The reply of the worker.
 * @param attempt - The attempt number, from 0.
 * @returns The text after `GOTCHA:` in the form `<cause> -> <fix>`, or undefined.
 */
export function lessonOf(report: string, attempt: number): string | undefined {
  return attempt > 0 ? /^GOTCHA:\s*(.*\S\s*->\s*\S.*)$/m.exec(report)?.[1]?.trim() : undefined;
}
