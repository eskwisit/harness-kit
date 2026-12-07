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
