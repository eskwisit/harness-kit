import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { git } from '@eskwisit/core';
import { isNotesFile, mergeNoteLines } from './merge-note-lines.ts';

const show = (dir: string, spec: string): string => {
  try {
    return git(dir, ['show', spec]) + '\n';
  } catch {
    return '';
  }
};

/**
 * Resolves the conflicted notes files of a merge with a line union. Other paths stay as they are.
 * @param dir - The worktree.
 * @param tree - The tree of the change that is applied.
 * @param paths - The conflicted paths.
 * @param from - Where our side is: the index stage 2 after a three-way merge, or the file on disk after a reject.
 * @returns The paths that are no notes files, and so still need a resolution.
 */
export function resolveNotes(dir: string, tree: string, paths: string[], from: 'index' | 'disk'): string[] {
  const notes = paths.filter(isNotesFile);
  for (const p of notes) {
    const ours = from === 'index' ? show(dir, `:2:${p}`) : existsSync(join(dir, p)) ? readFileSync(join(dir, p), 'utf8') : '';
    writeFileSync(join(dir, p), mergeNoteLines(ours, show(dir, `${tree}:${p}`)));
    if (from === 'disk') rmSync(join(dir, `${p}.rej`), { force: true });
  }
  return paths.filter((p) => !notes.includes(p));
}
