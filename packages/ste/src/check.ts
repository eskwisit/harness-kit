import type { Lexicon } from './dictionary.ts';
import { sentences, words, type Sentence } from './prose.ts';

export type SteIssue = { line: number; message: string };
export type SteOptions = { lexicon: Lexicon | null; terms: Set<string> };

const CONTRACTION = /\b\w+(n['’]t|['’](re|ve|ll|d|m))\b|\b(it|that|there|here|what)['’]s\b/i;
const PASSIVE = /\b(is|are|was|were|be|been|being)\s+(\w+ed|built|done|made|given|shown|sent|set|put|kept|found|known|seen|taken|written)\s+by\b/i;
const DETERMINER = /^(the|a|an|this|that|these|those|each|all|your|its|their|our|of|no|one|any)$/i;
const VERB_ONLY = /(ize|ise|ify)(s|d|ed|ing)?$/;
const IDENT = /[A-Z].*[A-Z]|\d|^[A-Z]{2,}$|['’]s$/;

export function checkProse(markdown: string, opts: SteOptions, only?: Set<number>): SteIssue[] {
  const touched = (s: Sentence) => !only || [...only].some((l) => l >= s.line && l <= s.end);
  return sentences(markdown).filter(touched).flatMap((s) => checkSentence(s, opts));
}

export function checkSentence(s: Sentence, opts: SteOptions): SteIssue[] {
  const list = words(s.text);
  const out: SteIssue[] = [];
  const max = isInstruction(list, opts.lexicon) ? 20 : 25;
  if (!s.table && list.length > max) out.push({ line: s.line, message: `${list.length} words, max ${max}: "${clip(s.text)}"` });
  if (CONTRACTION.test(s.text)) out.push({ line: s.line, message: `contraction: "${CONTRACTION.exec(s.text)![0]}"` });
  if (PASSIVE.test(s.text)) out.push({ line: s.line, message: `passive voice: "${PASSIVE.exec(s.text)![0]}", use the active voice` });
  if (opts.lexicon) out.push(...rejectedWords(list, s.line, opts));
  return out;
}

function isInstruction(list: string[], lex: Lexicon | null): boolean {
  const first = list[0];
  if (!first || first[0] !== first[0]?.toUpperCase()) return false;
  return lex ? lex.approved.has(first.toLowerCase()) && !/^(the|a|an|this|it|each|all)$/i.test(first) : false;
}

export function rejection(lex: Lexicon, word: string, previous?: string): string[] | null {
  const forms = stems(word.toLowerCase());
  const base = forms.find((s) => lex.rejected.has(s));
  if (!base || forms.some((s) => lex.approved.has(s))) return null;
  const entry = lex.rejected.get(base)!;
  const nounUse = previous !== undefined && DETERMINER.test(previous) && !entry.pos.includes('n') && !VERB_ONLY.test(word);
  return nounUse ? null : entry.alt;
}

function rejectedWords(list: string[], line: number, opts: SteOptions): SteIssue[] {
  const lex = opts.lexicon!;
  const seen = new Set<string>();
  return list.flatMap((w, i) => {
    if (IDENT.test(w) || opts.terms.has(w) || opts.terms.has(w.toLowerCase())) return [];
    const word = w.toLowerCase();
    const alt = rejection(lex, word, list[i - 1]);
    if (!alt || seen.has(word)) return [];
    seen.add(word);
    return [{ line, message: `"${w}" is not STE${alt.length ? `, use: ${alt.join(', ')}` : ''}` }];
  });
}

export function stems(word: string): string[] {
  const out = [word];
  for (const [suffix, add] of [['ies', 'y'], ['es', ''], ['s', ''], ['ed', ''], ['ed', 'e'], ['d', ''], ['ing', ''], ['ing', 'e'], ['ly', '']] as const) {
    if (word.length > suffix.length + 2 && word.endsWith(suffix)) out.push(word.slice(0, -suffix.length) + add);
  }
  return out;
}

const clip = (t: string) => (t.length > 60 ? `${t.slice(0, 57)}...` : t);
