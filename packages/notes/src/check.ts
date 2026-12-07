import { basename, dirname } from 'node:path';
import { NOTES_DIR, parse, type Kind } from './notes.ts';

/** One problem in a note file. */
export type NoteIssue = { file: string; message: string };

const KINDS: Record<string, Kind> = { gotchas: 'gotcha', decisions: 'decision' };

/** The maximum number of body lines in a note. */
export const MAX_BODY_LINES = 6;

/**
 * Checks the changed note files.
 * @param files - The changed files, relative to the repo root.
 * @param read - Reads a file of the repo.
 * @returns The problems: unknown folder, bad front matter, empty or long body.
 */
export function checkNotes(files: string[], read: (path: string) => string): NoteIssue[] {
  return files.filter((f) => f.startsWith(`${NOTES_DIR}/`) && f.endsWith('.md')).flatMap((file) => {
    const kind = KINDS[basename(dirname(file))];
    if (!kind) return [{ file, message: `put a note in ${NOTES_DIR}/gotchas or ${NOTES_DIR}/decisions` }];
    const text = read(file);
    if (!text.startsWith('---\n')) return [{ file, message: 'add the front matter: title, paths, status, created' }];
    try {
      const note = parse(kind, basename(file, '.md'), text);
      const lines = note.body.split('\n').filter((l) => l.trim()).length;
      if (!note.body) return [{ file, message: 'write the body: cause -> fix, or context -> choice -> why' }];
      return lines > MAX_BODY_LINES ? [{ file, message: `body has ${lines} lines, max ${MAX_BODY_LINES}` }] : [];
    } catch {
      return [{ file, message: 'paths must be a JSON array of globs' }];
    }
  });
}
