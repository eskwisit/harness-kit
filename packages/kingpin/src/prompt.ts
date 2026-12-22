import type { Role } from '@eskwisit/core';
import type { Ticket } from './store.ts';

const WRITER = [
  'Write and change files only with the Edit and Write tools. Bash runs read commands, git diff, git status and hk gate. Bash cannot write files.',
  'Do not write comments in code. Only write a doc comment on a public declaration, in the style of the context rules.',
  'Do not add a lint, type check or test bypass. Do not skip the git hooks. The context rules name the markers.',
  'Do not change harness.json, AGENTS.md, CLAUDE.md, .claude, lint, format or tsconfig files.',
  'Do not invent APIs, files or facts. Read the code before you change it.',
  'When information is missing, stop and reply BLOCKED: <reason>.',
];

const MERGER = [
  'The change of this ticket was applied with a three-way merge. Conflict markers (<<<<<<<, =======, >>>>>>>) are in the files.',
  'Resolve every conflict marker. Keep the intent of both sides. Do not drop a change. Leave no marker in any file.',
  'When git rejected hunks, .rej files are left and the goal holds the full patch: apply it by hand. Do not delete the .rej files: hk deletes them.',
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
    ...(writes ? [`Change only files that match: ${scope}.`, ...WRITER, ...(ticket.merge ? MERGER : [])] : READER),
    ...(writes ? [`Run "hk gate --ticket ${ticket.id}" until it passes. Only the gate proves that the work is done.`] : []),
    ...(writes ? ['If the gate failed and you corrected it, add one line: GOTCHA: <cause> -> <fix>. Write it only for a trap that the next worker can fall into again.'] : []),
    writes ? 'Reply with one line: DONE, or BLOCKED: <reason>.' : 'Reply with the facts, one per line. End with DONE.',
  ].join('\n');
}

export function message(ticket: Ticket, context: string, feedback?: string): string {
  return [
    `Ticket ${ticket.id}: ${ticket.goal}`,
    ticket.paths.length ? `Paths: ${ticket.paths.join(', ')}` : '',
    ticket.merge ? 'Find the files with conflict markers: git grep -n "^<<<<<<<". Resolve each one.' : '',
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
 * @param gateFailed - True when the gate of the ticket failed before: in a past attempt, or in a gate run of the worker.
 * @returns The text after `GOTCHA:` in the form `<cause> -> <fix>`, or undefined.
 */
export function lessonOf(report: string, gateFailed: boolean): string | undefined {
  return gateFailed ? /^GOTCHA:\s*(.*\S\s*->\s*\S.*)$/m.exec(report)?.[1]?.trim() : undefined;
}
