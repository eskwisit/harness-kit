import { matchesGlob } from 'node:path';
import { defaultLexicon, SOFTWARE_TERMS } from '@eskwisit/ste';
import { checkCode, checkProse, isCodeFile } from '@eskwisit/ste';
import { finding, live, type Check } from './types.ts';

export const ste: Check = (input) => {
  const { globs, terms } = input.profile.ste;
  const lex = defaultLexicon((input.profile.ste as { dictionary?: string }).dictionary);
  const opts = { lexicon: lex, terms: new Set([...SOFTWARE_TERMS, ...terms]) };
  const files = live(input).filter((c) => globs.some((g) => matchesGlob(c.path, g)));
  return [
    ...files.flatMap(({ path, status }) => {
      const only = status === 'A' ? undefined : new Set((input.snap.added.get(path) ?? []).map((a) => a.line));
      return (isCodeFile(path) ? checkCode : checkProse)(input.read(path), opts, only).map((i) => finding('ste', path, i.message, i.line));
    }),
  ];
};
