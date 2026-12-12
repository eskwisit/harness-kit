import { shellParts } from '@eskwisit/core';
import { APPROVE_COMMAND } from './approvals.ts';

const FLAG = /^-/;
const QUOTES = /^["']|["']$/g;
const REDIRECT = /[<>&]/;

const KNOWN: [RegExp, string][] = [
  [/^tsconfig([.\w-]*)\.json$/, 'the TypeScript config'],
  [/^(\.?eslintrc([.\w-]*)|eslint\.config\.[cm]?[jt]s)$/, 'the ESLint config'],
  [/^(\.?stylelintrc([.\w-]*)|stylelint\.config\.[cm]?[jt]s)$/, 'the Stylelint config'],
  [/^package\.json$/, 'the package manifest'],
  [/^(AGENTS|CLAUDE)\.md$/, 'the agent rules'],
];

function humanName(file: string): string {
  const path = file.replace(/\\/g, '/');
  const base = path.split('/').pop() ?? path;
  if (/(^|\/)\.github\/workflows\/[^/]+\.ya?ml$/.test(path) || /(^|\/)\.gitlab-ci\.ya?ml$/.test(path)) return 'the CI workflow';
  return KNOWN.find(([re]) => re.test(base))?.[1] ?? base;
}

function joinNames(names: string[]): string {
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * Gives the question to the user before a change to protected files: one short plain sentence that names what the agent wants to change, with no code and no command.
 * @param files - The paths of the protected files, relative to the repo root.
 * @returns The question.
 */
export function editPrompt(files: string[]): string {
  const names = [...new Set(files.map(humanName))];
  return `The agent wants to change ${joinNames(names)}. Do you agree?`;
}

/**
 * Gives the question to the user before an approval command runs.
 * @param cmd - The shell command that contains the approval command.
 * @returns The question.
 */
export function approvalPrompt(cmd: string): string {
  const part = shellParts(cmd).find((p) => APPROVE_COMMAND.test(p)) ?? '';
  const words = part.split(/\s+/);
  const args = words.slice(words.indexOf('approve') + 1);
  if (args.includes('--command')) return 'The agent wants to run one command that needs your approval. Do you agree?';
  const files = args.filter((a) => !FLAG.test(a) && !REDIRECT.test(a)).map((a) => a.replace(QUOTES, '')).filter(Boolean);
  return files.length ? editPrompt(files) : 'The agent wants to change files that need your approval. Do you agree?';
}
