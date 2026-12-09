import type { Plugin } from '@eskwisit/core';
import { notesCheck } from './notes-check.ts';
import { commands } from './commands.ts';
import { format, learn, select } from './notes.ts';

/** The notes harness for hk: the notes command, the notes check, the gotchas of the context and the lessons of the workers. */
export const plugin: Plugin = {
  commands,
  checks: { notes: notesCheck },
  context: (root, paths) => format(select(root, paths)),
  learn: (root, lesson) => void learn(root, lesson),
};
