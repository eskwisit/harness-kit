import { existsSync, readFileSync } from 'node:fs';
import { join, matchesGlob } from 'node:path';
import type { Profile } from '@eskwisit/core';
import { checkProse, defaultLexicon, isCodeFile, SOFTWARE_TERMS } from '@eskwisit/ste';

const HEAD = 'The prose of the files that you changed has words that are not ASD-STE100. Correct them now:';

/**
 * Checks the changed prose files for STE problems right after a Write or Edit tool call.
 * @param profile - The repo profile.
 * @param rels - The repo paths of the changed files.
 * @returns The findings as text, or null when no file matches the ste globs or the files are clean.
 */
export function steEditFindings(profile: Profile, rels: string[]): string | null {
  if (!profile.checks.includes('ste')) return null;
  const { globs, terms } = profile.ste;
  const opts = { lexicon: defaultLexicon((profile.ste as { dictionary?: string }).dictionary), terms: new Set([...SOFTWARE_TERMS, ...terms]) };
  const lines = rels
    .filter((r) => !isCodeFile(r) && globs.some((g) => matchesGlob(r, g)) && existsSync(join(profile.root, r)))
    .flatMap((r) => checkProse(readFileSync(join(profile.root, r), 'utf8'), opts).map((i) => `${r}:${i.line} ste: ${i.message}`));
  return lines.length ? `${HEAD}\n${lines.join('\n')}` : null;
}
