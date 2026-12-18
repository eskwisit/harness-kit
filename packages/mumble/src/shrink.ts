import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { MARK } from './voice.ts';

export type ShrinkOptions = { min: number; head: number; tail: number; keep: number };
export const DEFAULTS: ShrinkOptions = { min: 1200, head: 40, tail: 40, keep: 60 };

const IMPORTANT = /\b(error|errors|fail(ed|ure|s)?|exception|warn(ing)?|denied|not found|cannot|unable|panic|traceback|assert(ion)?|expected|received|TS\d{4}|ERR!?)\b|✗|✘|×/i;

const SUMMARY = /^\s*(ℹ (tests|suites|pass|fail|cancelled|skipped|todo|duration_ms) \d|Test Files\s+\d|Tests:?\s+\d|Test Suites:|\d+ passing\b|\d+ pending\b|# (tests|pass|fail) \d)/;
const PASSED = /ℹ pass [1-9]|\b\d+ passed\b|\b\d+ passing\b|# pass [1-9]/;
const FAILED = /ℹ fail [1-9]|\b[1-9]\d* failed\b|\b[1-9]\d* failing\b|# fail [1-9]|✖|\bFAIL\b|^not ok\b/m;
const ERROR = /\berror\b/i;

/**
 * Makes the log of a test run with no failure short: only the summary lines stay.
 * @param text - A tool result.
 * @returns The summary lines and a mark, or null when the text is not a passing test log or is short.
 */
export function compactPassingTests(text: string): string | null {
  const lines = text.split('\n');
  const rest = lines.filter((l) => !/^\s*(✔|✓|ok \d)/.test(l)).join('\n');
  if (text.length < 400 || !PASSED.test(text) || FAILED.test(rest) || ERROR.test(rest)) return null;
  const kept = lines.filter((l) => SUMMARY.test(l));
  if (!kept.length) return null;
  return `${kept.join('\n')}\n${MARK} ${lines.length - kept.length} lines of passing tests elided`;
}

export function shrinkText(text: string, opts: ShrinkOptions = DEFAULTS): string | null {
  const tests = compactPassingTests(text);
  if (tests) return tests;
  if (text.length < opts.min) return null;
  const lines = text.split('\n');
  if (lines.length <= opts.head + opts.tail + 1) return headTail(text, opts.min);
  const middle = lines.slice(opts.head, -opts.tail);
  const kept = middle.map((l, i) => [l, i] as const).filter(([l]) => IMPORTANT.test(l)).slice(0, opts.keep);
  const out = [...lines.slice(0, opts.head)];
  let last = -1;
  for (const [line, i] of kept) {
    if (i - last > 1) out.push(`${MARK} ${i - last - 1} lines elided`);
    out.push(line);
    last = i;
  }
  if (middle.length - 1 - last > 0) out.push(`${MARK} ${middle.length - 1 - last} lines elided`);
  out.push(...lines.slice(-opts.tail));
  const result = out.join('\n');
  return result.length < text.length ? result : null;
}

function headTail(text: string, min: number): string | null {
  const half = Math.floor(min / 2);
  if (text.length <= min * 2) return null;
  return `${text.slice(0, half)}\n${MARK} ${text.length - 2 * half} characters elided\n${text.slice(-half)}`;
}

const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

const folder = (session: string) => session.replace(/[^\w-]/g, '_');

function save(root: string, session: string, text: string): string {
  const dir = join(root, folder(session));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, `${createHash('sha256').update(text).digest('hex').slice(0, 12)}.txt`);
  writeFileSync(file, text, { mode: 0o600 });
  return file;
}

function prune(root: string, session: string): void {
  try {
    const limit = Date.now() - KEEP_MS;
    for (const name of readdirSync(root)) {
      if (name === '.gitignore' || name === folder(session)) continue;
      try {
        if (statSync(join(root, name)).mtimeMs < limit) rmSync(join(root, name), { recursive: true, force: true });
      } catch {
        continue;
      }
    }
  } catch {
    return;
  }
}

/**
 * Gives the folder of the full tool output in the working folder of the agent.
 *
 * @param cwd - The working folder of the agent.
 * @returns The absolute path of `<cwd>/.hk/mumble`.
 */
export function localRoot(cwd: string = process.cwd()): string {
  return join(resolve(cwd), '.hk', 'mumble');
}

/**
 * Writes the full tool output to `<cwd>/.hk/mumble/<session>/<hash>.txt`. The folder ignores itself in git, and session folders older than 7 days go away.
 * When the working folder is not writable, it writes to the temporary folder of the system.
 *
 * @param session - The session of the agent.
 * @param text - The full tool output.
 * @param cwd - The working folder of the agent. Default: the working folder of the process.
 * @returns The absolute path of the file, or null when no write is possible.
 */
export function store(session: string, text: string, cwd: string = process.cwd()): string | null {
  const root = localRoot(cwd);
  try {
    mkdirSync(root, { recursive: true, mode: 0o700 });
    if (!existsSync(join(root, '.gitignore'))) writeFileSync(join(root, '.gitignore'), '*\n');
    const file = save(root, session, text);
    prune(root, session);
    return file;
  } catch {
    try {
      return save(join(tmpdir(), 'mumble'), session, text);
    } catch {
      return null;
    }
  }
}

/**
 * Makes a long text short and keeps the full text on disk.
 *
 * @param session - The session of the agent.
 * @param text - The full text.
 * @param opts - The shrink options.
 * @param cwd - The working folder of the agent.
 * @returns The short text with the path of the full text on the last line, or null when the text stays.
 */
export function shrinkWithOriginal(session: string, text: string, opts?: ShrinkOptions, cwd?: string): string | null {
  const short = shrinkText(text, opts);
  if (!short) return null;
  const file = store(session, text, cwd);
  return file ? `${short}\n${MARK} original (${text.length} chars): ${file}` : null;
}

/**
 * Makes each long string in a value short and keeps the shape of the value.
 *
 * @param session - The session of the agent.
 * @param value - The tool output.
 * @param opts - The shrink options.
 * @param cwd - The working folder of the agent.
 * @returns The new value and true when a string changed.
 */
export function shrinkDeep<T>(session: string, value: T, opts?: ShrinkOptions, cwd?: string): { value: T; changed: boolean } {
  if (typeof value === 'string') {
    const s = shrinkWithOriginal(session, value, opts, cwd);
    return s ? { value: s as T, changed: true } : { value, changed: false };
  }
  if (!value || typeof value !== 'object') return { value, changed: false };
  let changed = false;
  const copy = (Array.isArray(value) ? [] : {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(value)) {
    const r = shrinkDeep(session, v, opts, cwd);
    copy[k] = r.value;
    changed ||= r.changed;
  }
  return { value: copy as T, changed };
}
