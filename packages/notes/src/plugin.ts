import { releaseChanged, stampRelease, type Plugin } from '@eskwisit/core';
import { notesCheck } from './notes-check.ts';
import { commands } from './commands.ts';
import { migrateMemory, migrateOld } from './migrate.ts';
import { promoteLines } from './promote.ts';
import { recallGotcha } from './signatures.ts';
import type { Gotcha } from './gotcha.ts';
import { format, learn, select } from './notes.ts';

const STAMP = 'notes-version';

function migrateNotes(root: string): Gotcha[] {
  if (!releaseChanged(root, STAMP)) return [];
  const made = [...migrateOld(root), ...migrateMemory(root)];
  stampRelease(root, STAMP);
  return made;
}

/** The notes harness for hk: the notes command, the notes check, the gotchas of the context, the lessons of the workers, the recall of the gotcha of a gate error signature, and, at the start of a session, the move of notes in the old format and the gotchas to make into a lint rule or a test. */
export const plugin: Plugin = {
  commands,
  checks: { notes: notesCheck },
  context: (root, paths) => format(select(root, paths)),
  learn: (root, lesson) => void learn(root, lesson),
  recall: (root, lesson) => {
    const g = recallGotcha(root, lesson.sig);
    return g ? format([g]) : [];
  },
  start: (root) => {
    const made = migrateNotes(root);
    return [...(made.length ? [`hk moved ${made.length} gotchas from the old notes format into the gotcha tree.`] : []), ...promoteLines(root)];
  },
};
