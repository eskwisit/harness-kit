import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isNotesFile, mergeNoteLines } from '../src/merge-note-lines.ts';

test('isNotesFile accepts only markdown files under .agents/notes', () => {
  assert.equal(isNotesFile('.agents/notes/src/any.md'), true);
  assert.equal(isNotesFile('.agents/notes/x.txt'), false);
  assert.equal(isNotesFile('docs/a.md'), false);
});

test('mergeNoteLines keeps ours in order and appends the new lines of theirs', () => {
  const ours = '- a (2026-01-01)\n- b (2026-01-02)\n';
  const theirs = '- a (2026-01-01)\n- c (2026-01-03)\n';
  assert.equal(mergeNoteLines(ours, theirs), '- a (2026-01-01)\n- b (2026-01-02)\n- c (2026-01-03)\n');
});

test('mergeNoteLines keeps one gotcha line with the higher seen counter', () => {
  assert.equal(mergeNoteLines('- a (2026-01-01, seen 49)\n- b (2026-01-01)\n', '- a (2026-01-05, seen 50)\n'), '- a (2026-01-05, seen 50)\n- b (2026-01-01)\n');
  assert.equal(mergeNoteLines('- a (2026-01-01, seen 50)\n', '- a (2026-01-05, seen 49)\n- a (2026-01-06)\n'), '- a (2026-01-01, seen 50)\n');
});

test('mergeNoteLines handles empty sides and drops blank lines', () => {
  assert.equal(mergeNoteLines('', ''), '');
  assert.equal(mergeNoteLines('', '- a (2026-01-01)\n'), '- a (2026-01-01)\n');
  assert.equal(mergeNoteLines('# T\n\n- a (2026-01-01)\n', '# T\n'), '# T\n- a (2026-01-01)\n');
});
