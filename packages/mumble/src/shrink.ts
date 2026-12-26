import { isEnvelope, readable, readEnvelopes, STREAMS, type Envelope, type Wrapped } from './envelope.ts';
import { headTail, IMPORTANT } from './excerpt.ts';
import { store } from './store.ts';
import { MARK } from './voice.ts';

/** The limits of a shrink: the smallest text to shrink, the lines at the start and the end, and the most important lines between them. */
export type ShrinkOptions = { min: number; head: number; tail: number; keep: number };

/** The limits when the caller gives none. */
export const DEFAULTS: ShrinkOptions = { min: 1200, head: 40, tail: 40, keep: 60 };

const SUMMARY = /^\s*(ℹ (tests|suites|pass|fail|cancelled|skipped|todo|duration_ms) \d|Test Files\s+\d|Tests:?\s+\d|Test Suites:|\d+ passing\b|\d+ pending\b|# (tests|pass|fail) \d)/;
const PASSED = /ℹ pass [1-9]|\b\d+ passed\b|\b\d+ passing\b|# pass [1-9]/;
const FAILED = /ℹ fail [1-9]|\b[1-9]\d* failed\b|\b[1-9]\d* failing\b|# fail [1-9]|✖|\bFAIL\b|^not ok\b/m;
const ERROR = /\berror\b/i;
const HAS_ORIGINAL = /\[mumble\] original \(\d+ chars\): [^\n]+\n?$/;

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

function shrinkPlain(text: string, opts: ShrinkOptions): string | null {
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

function shrinkStream(text: string, opts: ShrinkOptions, failed: boolean): string | null {
  const tests = failed ? null : compactPassingTests(text);
  if (tests) return tests;
  if (text.length < opts.min) return null;
  const lines = (shrinkPlain(text, opts) ?? text).split('\n');
  const result = lines.map((line) => headTail(line, opts.min) ?? line).join('\n');
  return result === text ? null : result;
}

function shrinkEnvelope(value: Envelope, opts: ShrinkOptions): Envelope | null {
  const failed = typeof value['exitCode'] === 'number' && value['exitCode'] !== 0;
  const streams = STREAMS.flatMap((key) => {
    const text = value[key];
    if (typeof text !== 'string') return [];
    const short = shrinkStream(text, opts, failed);
    return short === null ? [] : [[key, short] as const];
  });
  return streams.length ? { ...value, ...Object.fromEntries(streams) } : null;
}

type Note = () => string | null;

function withNote(original: Envelope, short: Envelope, line: string): Envelope {
  const key = STREAMS.find((k) => short[k] !== original[k])!;
  return { ...short, [key]: `${String(short[key])}\n${line}` };
}

function shrinkWrapped({ parts, tail }: Wrapped, opts: ShrinkOptions, note?: Note): Wrapped | null {
  if (parts.some(({ value }) => STREAMS.some((key) => HAS_ORIGINAL.test(String(value[key]))))) return null;
  const shorts = parts.map(({ value }) => shrinkEnvelope(value, opts));
  const first = shorts.findIndex(Boolean);
  if (first === -1) return null;
  const line = note?.();
  if (line === null) return null;
  const next = parts.map((part, i) => {
    const short = shorts[i];
    if (!short) return part;
    const value = line && i === first ? withNote(part.value, short, line) : short;
    return { value, source: `${/^\s*/.exec(part.source)![0]}${JSON.stringify(value)}` };
  });
  return { parts: next, tail };
}

const joined = ({ parts, tail }: Wrapped) => `${parts.map((part) => part.source).join('')}${tail}`;

/**
 * Makes a long text short. The start, the end and the important lines stay.
 * In a shell result in JSON, it makes `stdout` and `stderr` short and keeps the other fields and the text after the JSON.
 *
 * @param text - A tool result.
 * @param opts - The shrink options.
 * @returns The short text, or null when the text stays.
 */
export function shrinkText(text: string, opts: ShrinkOptions = DEFAULTS): string | null {
  const wrapped = readEnvelopes(text);
  if (!wrapped) return compactPassingTests(text) ?? shrinkPlain(text, opts);
  const short = shrinkWrapped(wrapped, opts);
  return short && joined(short);
}

function originalLine(session: string, text: string, cwd?: string): string | null {
  const file = store(session, text, cwd);
  return file && `${MARK} original (${text.length} chars): ${file}`;
}

/**
 * Makes a long text short and keeps the full text on disk. It does not change a text that is already short.
 *
 * @param session - The session of the agent.
 * @param text - The full text.
 * @param opts - The shrink options.
 * @param cwd - The working folder of the agent.
 * @returns The short text, or null when the text stays. The path of the full text is on the last line. In a shell result in JSON, it is on the last line of the first short stream.
 */
export function shrinkWithOriginal(session: string, text: string, opts: ShrinkOptions = DEFAULTS, cwd?: string): string | null {
  const wrapped = readEnvelopes(text);
  if (wrapped) {
    const result = shrinkWrapped(wrapped, opts, () => originalLine(session, readable(wrapped), cwd));
    return result && joined(result);
  }
  if (HAS_ORIGINAL.test(text)) return null;
  const short = shrinkText(text, opts);
  const line = short && originalLine(session, text, cwd);
  return line ? `${short}\n${line}` : null;
}

/**
 * Makes each long string in a value short and keeps the shape of the value. A shell result changes as in {@link shrinkWithOriginal}.
 *
 * @param session - The session of the agent.
 * @param value - The tool output.
 * @param opts - The shrink options.
 * @param cwd - The working folder of the agent.
 * @returns The new value and true when a string changed.
 */
export function shrinkDeep<T>(session: string, value: T, opts: ShrinkOptions = DEFAULTS, cwd?: string): { value: T; changed: boolean } {
  if (typeof value === 'string') {
    const s = shrinkWithOriginal(session, value, opts, cwd);
    return s ? { value: s as T, changed: true } : { value, changed: false };
  }
  if (isEnvelope(value)) {
    const wrapped = { parts: [{ value, source: '' }], tail: '' };
    const short = shrinkWrapped(wrapped, opts, () => originalLine(session, readable(wrapped), cwd));
    return short ? { value: short.parts[0]!.value as T, changed: true } : { value, changed: false };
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
