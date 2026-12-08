import { finding, live, type Check } from '@eskwisit/core';
import { checkNotes } from './check.ts';

/** Gate check: the changed micro-notes have the right folder, front matter and body size. */
export const notesCheck: Check = (input) =>
  checkNotes(live(input).map((c) => c.path), input.read).map((i) => finding('notes', i.file, i.message));
