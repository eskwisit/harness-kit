import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { HARNESS_FILE, type SkillHarness } from './types.ts';

const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === 'string');
const pairs = (v: unknown, a: string, b: string): boolean =>
  Array.isArray(v) && v.every((o) => !!o && typeof o === 'object' && typeof o[a] === 'string' && typeof o[b] === 'string');

/**
 * Checks the shape of a parsed harness.json.
 * @param data - The parsed JSON.
 * @returns The problem, or an empty string if the harness is valid.
 */
export function harnessProblem(data: unknown): string {
  const h = data as Record<string, unknown> | null;
  if (!h || typeof h !== 'object' || Array.isArray(h)) return 'harness.json is not an object';
  if (typeof h.name !== 'string' || typeof h.description !== 'string') return 'harness.json needs a string name and description';
  if (!strings(h.globs) || !strings(h.rules)) return 'harness.json globs and rules must be lists of strings';
  if (!pairs(h.steps, 'name', 'cmd')) return 'harness.json steps must be a list of { name, cmd }';
  if (!pairs(h.forbid, 'pattern', 'message')) return 'harness.json forbid must be a list of { pattern, message }';
  const bad = (h.forbid as SkillHarness['forbid']).find((f) => !validRegex(f.pattern));
  return bad ? `harness.json forbid pattern is not a regex: ${bad.pattern}` : '';
}

const validRegex = (p: string): boolean => {
  try {
    return !!new RegExp(p);
  } catch {
    return false;
  }
};

/**
 * Reads the harness.json beside a SKILL.md.
 * @param root - The repo root.
 * @param file - The path of the SKILL.md, relative to the root.
 * @returns The harness, undefined if there is no file, or the problem as a string.
 */
export function readHarness(root: string, file: string): SkillHarness | string | undefined {
  const path = join(root, dirname(file), HARNESS_FILE);
  if (!existsSync(path)) return undefined;
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return 'harness.json is not valid JSON';
  }
  return harnessProblem(data) || (data as SkillHarness);
}
