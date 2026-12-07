import { matchesGlob } from 'node:path';
import { lexicon, loadDictionary, SOFTWARE_TERMS, type Lexicon } from '@eskwisit/ste';
import { checkProse } from '@eskwisit/ste';
import { finding, live, type Check } from './types.ts';

let cached: { path: string | undefined; lex: Lexicon | null } | null = null;

export function steLexicon(path?: string): Lexicon | null {
  if (cached?.path !== path || !cached) {
    const dict = loadDictionary(path);
    cached = { path, lex: dict ? lexicon(dict) : null };
  }
  return cached.lex;
}

export const ste: Check = (input) => {
  const { globs, terms } = input.profile.ste;
  const lex = steLexicon((input.profile.ste as { dictionary?: string }).dictionary);
  const opts = { lexicon: lex, terms: new Set([...SOFTWARE_TERMS, ...terms]) };
  const files = live(input).filter((c) => globs.some((g) => matchesGlob(c.path, g)));
  return [
    ...files.flatMap(({ path, status }) => {
      const only = status === 'A' ? undefined : new Set((input.snap.added.get(path) ?? []).map((a) => a.line));
      return checkProse(input.read(path), opts, only).map((i) => finding('ste', path, i.message, i.line));
    }),
  ];
};
