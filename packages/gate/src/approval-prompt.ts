import { shellParts } from '@eskwisit/core';
import { APPROVE_COMMAND } from './approvals.ts';

const FLAG = /^-/;
const QUOTES = /^["']|["']$/g;

/**
 * Gives the question to the user before a change to protected files: short ASD-STE100 text, with no code and no command.
 * @param files - The paths of the protected files, relative to the repo root.
 * @returns The question.
 */
export function editPrompt(files: string[]): string {
  const these = files.length > 1 ? 'These files' : 'This file';
  return `Let the agent change ${files.join(', ')}? ${these} must have your approval.`;
}

/**
 * Gives the question to the user before an approval command runs.
 * @param cmd - The shell command that contains the approval command.
 * @returns The question.
 */
export function approvalPrompt(cmd: string): string {
  const part = shellParts(cmd).find((p) => APPROVE_COMMAND.test(p)) ?? '';
  const args = part.split(/\s+/).slice(part.split(/\s+/).indexOf('approve') + 1);
  if (args.includes('--command')) return 'Let the agent run one command that must have your approval?';
  const files = args.filter((a) => !FLAG.test(a)).map((a) => a.replace(QUOTES, ''));
  return files.length ? editPrompt(files) : 'Let the agent change files that must have your approval?';
}
