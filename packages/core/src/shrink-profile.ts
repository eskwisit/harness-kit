import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { detect, PROFILE_FILE } from './profile.ts';

type Json = Record<string, unknown>;

const SPREAD_KEYS = ['commit', 'limits', 'ste', 'roles', 'models', 'thinking'];
const MERGED_KEYS = [...SPREAD_KEYS, 'protected', 'plugins'];
const USER_KEYS = ['root', 'worktrees', 'run', 'agents'];

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string');

function withoutDefaults(file: Json, base: Json): Json {
  return Object.fromEntries(Object.entries(file).filter(([k, v]) => !(Object.hasOwn(base, k) && isDeepStrictEqual(v, base[k]))));
}

function shrinkValue(key: string, value: unknown, base: unknown): unknown {
  if (isDeepStrictEqual(value, base)) return undefined;
  if (key === 'protected' && isStrings(value) && isStrings(base)) return value.filter((g) => !base.includes(g));
  if (key === 'plugins' && isStrings(value) && isStrings(base)) return value.filter((n) => n.startsWith('!') || !base.includes(n));
  if (SPREAD_KEYS.includes(key) && isObject(value) && isObject(base)) return withoutDefaults(value, base);
  return value;
}

const isEmpty = (v: unknown): boolean => (Array.isArray(v) && v.length === 0) || (isObject(v) && Object.keys(v).length === 0);

const dropped = (key: string, value: unknown): boolean => value === undefined || (MERGED_KEYS.includes(key) && isEmpty(value));

/**
 * Removes from harness.json each value that is equal to the detected default, so that the file keeps only the choices of the repo.
 * The profile that hk reads from the file stays the same, also with the settings of the user. The schema link, unknown keys and the keys that user settings change (worktrees, run, agents) stay.
 * @param root - The repo root.
 * @returns The path of harness.json when hk changed it, else an empty list.
 */
export function shrinkProfile(root: string): string[] {
  const path = join(root, PROFILE_FILE);
  if (!existsSync(path)) return [];
  const file = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  if (!isObject(file)) return [];
  const base = detect(root) as unknown as Json;
  const kept = Object.entries(file)
    .map(([k, v]): [string, unknown] => [k, Object.hasOwn(base, k) && !USER_KEYS.includes(k) ? shrinkValue(k, v, base[k]) : v])
    .filter(([k, v]) => !dropped(k, v));
  const next = Object.fromEntries(kept);
  if (isDeepStrictEqual(next, file)) return [];
  writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`);
  return [path];
}
