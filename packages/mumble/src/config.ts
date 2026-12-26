import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { lexicon, loadDictionary, type Lexicon } from '@eskwisit/ste';
import { DEFAULTS } from './shrink.ts';
import { VOICES, type Voice } from './voice.ts';

export type Config = { voice: Voice; limit: number };

export const CONFIG_FILE = join(process.env['XDG_CONFIG_HOME'] ?? join(homedir(), '.config'), 'mumble', 'config.json');

const MIN_LIMIT = 4000;

export function readConfig(file = CONFIG_FILE): Config {
  const raw = parse(file);
  return {
    voice: VOICES.includes(raw.voice as Voice) ? (raw.voice as Voice) : 'ste',
    limit: Number.isFinite(raw.limit) ? Math.max(MIN_LIMIT, Number(raw.limit)) : DEFAULTS.limit,
  };
}

function parse<T = Config>(file: string): Partial<T> {
  try {
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Partial<T>) : {};
  } catch {
    return {};
  }
}

const FROM_HARNESS: Record<string, Voice> = { ste: 'ste', mumble: 'mumble', ultra: 'ultra', terse: 'mumble', normal: 'off' };

/**
 * Finds the voice that the harness.json of the repo sets in `agents.voice`. The search goes up from the folder to the repo root.
 * @param cwd - The start folder.
 * @returns The mumble voice, or null when no harness.json sets a voice.
 */
export function repoVoice(cwd = process.cwd()): Voice | null {
  for (let dir = cwd; ; dir = dirname(dir)) {
    const file = join(dir, 'harness.json');
    if (existsSync(file)) return FROM_HARNESS[parse<{ agents: { voice?: string } }>(file).agents?.voice ?? ''] ?? null;
    if (existsSync(join(dir, '.git')) || dirname(dir) === dir) return null;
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
