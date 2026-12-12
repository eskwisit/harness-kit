import { matchesGlob } from 'node:path';
import { finding, type Check } from './types.ts';

const dotless = (s: string) => s.replace(/(^|\/)\.(?=[^/.*])/g, '$1');

/**
 * Tells if a path matches one of some globs. A glob also matches the path without its leading dots.
 * @param path - The path, relative to the repo root.
 * @param globs - The globs.
 * @returns A yes when one glob matches the path.
 */
export const match = (path: string, globs: string[]) =>
  globs.some((g) => matchesGlob(path, g) || matchesGlob(dotless(path), dotless(g)));

export const protectedFiles: Check = (input) =>
  input.snap.changes
    .filter((c) => match(c.path, input.profile.protected) && !match(c.path, input.allow ?? []))
    .map((c) => finding('protected', c.path, `protected file without the approval of the user. Run: hk approve ${c.path}. hk then asks the user in this session.`));

/** Glob of the note files that hk notes writes. Each role may change them. */
export const NOTES_GLOB = '.agents/notes/**';

export const scope = (globs: string[]): Check => (input) =>
  input.snap.changes
    .filter((c) => !match(c.path, globs) && !match(c.path, [NOTES_GLOB]))
    .map((c) => finding('scope', c.path, `outside the ticket scope: ${globs.join(', ')}`));

/**
 * Flags each existing file that the role changes and that matches a deny glob. A new file is not flagged.
 * @param globs The deny globs of the role.
 * @param role The id of the role.
 * @returns A check that gives a deny finding for each such file.
 */
export const deny = (globs: string[], role: string): Check => (input) =>
  input.snap.changes
    .filter((c) => c.status !== 'A' && match(c.path, globs) && !match(c.path, [NOTES_GLOB]))
    .map((c) => finding('deny', c.path, `the ${role} role must not change this existing file: ${globs.join(', ')}`));
