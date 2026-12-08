import { checkNotes } from '@eskwisit/harness-notes';
import { finding, live, type Check } from './types.ts';

/** Checks the changed micro-notes: folder, front matter and body size. */
export const notes: Check = (input) =>
  checkNotes(live(input).map((c) => c.path), input.read).map((i) => finding('notes', i.file, i.message));
