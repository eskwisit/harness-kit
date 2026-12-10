import type { Plugin } from '@eskwisit/core';
import { notesCheck } from './notes-check.ts';
import { commands } from './commands.ts';
import { migrateOld } from './migrate.ts';
import { format, learn, select } from './notes.ts';

/** The notes harness for hk: the notes command, the notes check, the gotchas of the context, the lessons of the workers, and the move of notes in the old format at the start of a session. */
export const plugin: Plugin = {
  commands,
  checks: { notes: notesCheck },
  context: (root, paths) => format(select(root, paths)),
  learn: (root, lesson) => void learn(root, lesson),
  start: (root) => {
    const made = migrateOld(root);
    return made.length ? [`hk moved ${made.length} gotchas from the old notes format into the gotcha tree.`] : [];
  },
};
