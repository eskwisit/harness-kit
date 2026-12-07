import { matchesGlob } from 'node:path';
import { finding, type Check } from './types.ts';

const match = (path: string, globs: string[]) => globs.some((g) => matchesGlob(path, g));

export const protectedFiles: Check = (input) =>
  input.snap.changes
    .filter((c) => match(c.path, input.profile.protected) && !match(c.path, input.allow ?? []))
    .map((c) => finding('protected', c.path, 'protected file: only a human may change it'));

export const scope = (globs: string[]): Check => (input) =>
  input.snap.changes
    .filter((c) => !match(c.path, globs))
    .map((c) => finding('scope', c.path, `outside the ticket scope: ${globs.join(', ')}`));
