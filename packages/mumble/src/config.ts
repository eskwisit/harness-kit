import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { lexicon, loadDictionary, type Lexicon } from '@eskwisit/ste';
import { VOICES, type Voice } from './voice.ts';

export type Config = { voice: Voice; min: number };

export const CONFIG_FILE = join(process.env['XDG_CONFIG_HOME'] ?? join(homedir(), '.config'), 'cbx-mumble', 'config.json');

export function readConfig(file = CONFIG_FILE): Config {
  const raw = parse(file);
  return {
    voice: VOICES.includes(raw.voice as Voice) ? (raw.voice as Voice) : 'ste',
    min: Number.isFinite(raw.min) ? Math.max(1000, Number(raw.min)) : 3000,
  };
}

function parse(file: string): Partial<Config> {
  try {
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Partial<Config>) : {};
  } catch {
    return {};
  }
}

export function writeConfig(patch: Partial<Config>, file = CONFIG_FILE) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify({ ...readConfig(file), ...patch }, null, 2)}\n`);
  renameSync(tmp, file);
}

let cached: Lexicon | null | undefined;

export function steLexicon(): Lexicon | null {
  if (cached === undefined) {
    const dict = loadDictionary();
    cached = dict ? lexicon(dict) : null;
  }
  return cached;
}

export const EXEMPT = new Set(['read', 'edit', 'write', 'multiedit', 'notebookedit', 'todowrite', 'task', 'agent', 'skill', 'askuserquestion', 'exitplanmode', 'taskwait', 'asktool']);
