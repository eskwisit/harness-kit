import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { git } from './git.ts';
import { PROFILE_FILE } from './profile.ts';
import type { Effort } from './thinking.ts';

/** The values that an agent finds at the start of a session: the models of each tier or role, and the highest thinking level of these models. */
export type Pins = { models?: Record<string, string[]>; thinking?: { max?: Effort } };

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

function pinFile(root: string): string | null {
  try {
    return join(git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']), 'hk', 'pinned.json');
  } catch {
    return null;
  }
}

function readJson(file: string | null): Json | null {
  if (!file || !existsSync(file)) return null;
  try {
    const value: unknown = JSON.parse(readFileSync(file, 'utf8'));
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}

function save(file: string, value: Json) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

const entries = (pins: Pins): [string, string, unknown][] =>
  Object.entries(pins).flatMap(([section, values]) => Object.entries((values ?? {}) as Json).filter(([, v]) => v !== undefined).map(([k, v]): [string, string, unknown] => [section, k, v]));

/**
 * Writes the values that the agent found into harness.json, so that the models live in harness.json and not in the code of hk.
 * hk records each value that it wrote. A value that the user changed after that stays. A value that hk wrote before gets the new value.
 * @param root - The repo root.
 * @param pins - The values that the agent found.
 * @returns The path of harness.json, relative to the root, when hk changed it. Else an empty list. hk writes no file when harness.json does not exist or is not a JSON object.
 */
export function pinProfile(root: string, pins: Pins): string[] {
  const path = join(root, PROFILE_FILE);
  const file = readJson(path);
  if (!file) return [];
  const record = pinFile(root);
  const pinned = readJson(record) ?? {};
  const before = { ...pinned };
  let changed = false;
  for (const [section, key, value] of entries(pins)) {
    const own = isObject(file[section]) ? file[section] : {};
    const now = own[key];
    const id = `${section}.${key}`;
    if (now !== undefined && !isDeepStrictEqual(now, pinned[id])) continue;
    pinned[id] = value;
    if (isDeepStrictEqual(now, value)) continue;
    file[section] = { ...own, [key]: value };
    changed = true;
  }
  if (record && !isDeepStrictEqual(before, pinned)) save(record, pinned);
  if (!changed) return [];
  save(path, file);
  return [PROFILE_FILE];
}
