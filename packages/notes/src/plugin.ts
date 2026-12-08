import type { Plugin } from '@eskwisit/core';
import { notesCheck } from './notes-check.ts';
import { commands } from './commands.ts';
import { format, list, select } from './notes.ts';

/** The notes harness for hk: the notes command, the notes check and the notes of the context. */
export const plugin: Plugin = {
  commands,
  checks: { notes: notesCheck },
  context: (root, paths) => format(select(list(root), paths)),
};
