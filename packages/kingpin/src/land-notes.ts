import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { git, gitLimits } from '@eskwisit/core';
import { isNotesFile, mergeNoteLines } from './merge-note-lines.ts';

const present = (root: string, tree: string, path: string): string | undefined => {
  try {
    return `${git(root, ['show', `${tree}:${path}`])}\n`;
  } catch {
    return undefined;
  }
};

/**
 * Lands a change that did not apply because of notes files. It applies the patch without the notes files, then merges each notes file with a line union.
 * It changes nothing when a file that is no notes file does not apply, or when the change removes a notes file.
 * @param root - The main checkout.
 * @param patch - The binary diff of the change.
 * @param base - The tree the change started from.
 * @param tree - The tree of the change.
 * @returns True when the change landed, false when a merger is needed.
 */
export function landNotes(root: string, patch: string, base: string, tree: string): boolean {
  const changed = git(root, ['diff', '--name-only', base, tree]).split('\n').filter(Boolean);
  const notes = changed.filter(isNotesFile);
  if (!notes.length) return false;
  const theirs = new Map(notes.map((p) => [p, present(root, tree, p)] as const));
  if ([...theirs.values()].some((text) => text === undefined)) return false;
  try {
    execFileSync('git', ['apply', '--whitespace=nowarn', ...notes.map((p) => `--exclude=${p}`), '-'], { cwd: root, input: patch, stdio: ['pipe', 'pipe', 'pipe'], ...gitLimits() });
  } catch {
    return false;
  }
  for (const [p, text] of theirs) {
    const file = join(root, p);
    writeFileSync(file, mergeNoteLines(existsSync(file) ? readFileSync(file, 'utf8') : '', text ?? ''));
  }
  return true;
}
