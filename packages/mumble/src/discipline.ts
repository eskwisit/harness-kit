import { rejection, SOFTWARE_TERMS, type Lexicon } from '@eskwisit/ste';

const TERMS = new Set(SOFTWARE_TERMS);
import type { Voice } from './voice.ts';

const FENCE = /```[\s\S]*?(?:```|$)/g;
const INLINE = /`[^`]*`/g;
const ARTICLE = /\b(?:the|a|an)\b/gi;
const BUDGET: Partial<Record<Voice, number>> = { mumble: 400, ste: 700 };

export type Measure = { tokens: number; words: number; articles: number; rejected: string[] };

export function measure(text: string, lex: Lexicon | null): Measure {
  const prose = text.replace(FENCE, ' ').replace(INLINE, ' ');
  const words = prose.match(/[A-Za-z][A-Za-z'-]*/g) ?? [];
  const rejected = lex
    ? [...new Set(words.flatMap((w, i) => (/[A-Z].*[A-Z]/.test(w) || TERMS.has(w.toLowerCase()) ? [] : rejection(lex, w, words[i - 1]) ? [w.toLowerCase()] : [])))]
    : [];
  return { tokens: Math.round(prose.trim().length / 4), words: words.length, articles: (prose.match(ARTICLE) ?? []).length, rejected };
}

export function feedback(voice: Voice, m: Measure, lex: Lexicon | null): string {
  const parts: string[] = [];
  const budget = BUDGET[voice];
  if (budget && m.tokens > budget) parts.push(`~${m.tokens} tokens, budget ${budget}`);
  if (voice === 'ultra' && m.words >= 40 && m.articles * 15 > m.words) parts.push(`${m.articles} articles in ${m.words} words`);
  if (voice === 'ste' && lex && m.rejected.length) {
    const list = m.rejected.slice(0, 5).map((w) => `${w}->${rejection(lex, w)?.[0] ?? '?'}`);
    parts.push(`not STE: ${list.join(', ')}`);
  }
  return parts.length ? ` Last reply broke the voice: ${parts.join('; ')}. Fix it.` : '';
}
