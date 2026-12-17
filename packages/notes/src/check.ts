import { basename } from 'node:path';
import { MAX_GOTCHAS, NOTES_DIR } from './gotcha.ts';

/** One problem in a file of the gotcha tree. */
export type NoteIssue = { file: string; message: string };

const BULLET = /^- .*\S\s*->\s*\S.* \(\d{4}-\d{2}-\d{2}(, seen ([2-9]|\d{2,}))?\)$/;
const RULE_BULLET = /^- [a-z0-9][\w.-]*: \S.* \(\d{4}-\d{2}-\d{2}(, seen ([2-9]|\d{2,}))?\)$/;

/**
 * Checks the changed files of the gotcha tree.
 * @param files - The changed files, relative to the repo root.
 * @param read - Reads a file of the repo.
 * @returns The problems: a bad file name, a line that is not a gotcha, too many gotchas.
 */
export function checkNotes(files: string[], read: (path: string) => string): NoteIssue[] {
  return files.filter((f) => f.startsWith(`${NOTES_DIR}/`) && f.endsWith('.md')).flatMap((file) => {
    if (!/^[a-z0-9]+$/.test(basename(file, '.md'))) return [{ file, message: 'name the file <type>.md: spec, any or a file extension' }];
    const lines = read(file).split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    const bullet = basename(file, '.md') === 'rules' ? RULE_BULLET : BULLET;
    const bad = lines.filter((l) => !bullet.test(l));
    if (bad.length) return [{ file, message: `write each gotcha as "- <cause> -> <fix> (YYYY-MM-DD)" or "(YYYY-MM-DD, seen <n>)" with n of 2 or more: ${bad[0]}` }];
    return lines.length > MAX_GOTCHAS ? [{ file, message: `${lines.length} gotchas, max ${MAX_GOTCHAS}: remove the old ones` }] : [];
  });
}
