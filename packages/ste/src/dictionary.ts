import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import bundled from './ste-dictionary.json' with { type: 'json' };

export type Rejected = { pos: string[]; alt: string[] };

export type Dictionary = {
  source: string;
  approved: string[];
  rejected: Record<string, Rejected>;
};

export const DEFAULT_PATH = join(
  process.env['XDG_CONFIG_HOME'] ?? join(homedir(), '.config'),
  'cbh-harness',
  'ste-dictionary.json',
);

export const dictionaryPath = (configured?: string) =>
  process.env['HK_STE_DICT'] ?? configured ?? DEFAULT_PATH;

export function loadDictionary(configured?: string): Dictionary {
  const file = dictionaryPath(configured);
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Dictionary) : (bundled as Dictionary);
}

export type Lexicon = { approved: Set<string>; rejected: Map<string, Rejected> };

export function lexicon(dict: Dictionary): Lexicon {
  return { approved: new Set(dict.approved), rejected: new Map(Object.entries(dict.rejected)) };
}

let cached: { path: string | undefined; lex: Lexicon } | null = null;

/**
 * Gives the lexicon of the dictionary at the configured path, or of the dictionary in this package.
 * @param configured - The path of a dictionary file, from the repo profile.
 * @returns The approved and rejected words, cached for each path.
 */
export function defaultLexicon(configured?: string): Lexicon {
  if (cached?.path !== configured || !cached) cached = { path: configured, lex: lexicon(loadDictionary(configured)) };
  return cached.lex;
}
