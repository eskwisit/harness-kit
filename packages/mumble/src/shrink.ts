import { cutLines } from './cut-lines.ts';
import { isEnvelope, readEnvelopes, STREAMS, type Envelope } from './envelope.ts';
import { store } from './store.ts';
import { foldPassingTests, toUnits, unitText, withoutNoise } from './units.ts';
import { MARK } from './voice.ts';

/** The limit of a shrink: a text with at most this number of characters does not change. */
export type ShrinkOptions = { limit: number };

/** The limit when the caller gives none. It is approximately 4000 tokens. */
export const DEFAULTS: ShrinkOptions = { limit: 16_000 };

const HAS_ORIGINAL = /\[mumble\] original \(\d+ chars\): [^\n]+\n?$/;
const ORIGINAL_FILE = /[\\/]mumble[\\/]+[\w-]+[\\/]+[0-9a-f]{12}\.txt/;

type Note = (text: string) => string | null;

function shorten(text: string, { limit }: ShrinkOptions, failed: boolean): string | null {
  const all = toUnits(text);
  const folded = failed ? null : foldPassingTests(all);
  let units = folded ?? all;
  if (unitText(units).length > limit) units = withoutNoise(units);
  if (unitText(units).length > limit) units = cutLines(units, limit);
  const result = unitText(units);
  return result.length < text.length ? result : null;
}

function shrinkStream(text: string, opts: ShrinkOptions, note: Note, failed = false): string | null {
  if (HAS_ORIGINAL.test(text)) return null;
  const short = shorten(text, opts, failed);
  const line = short === null ? null : note(text);
  if (short === null || line === null) return null;
  const result = line ? `${short}\n${line}` : short;
  return result.length < text.length ? result : null;
}

function shrinkEnvelope(value: Envelope, opts: ShrinkOptions, note: Note): Envelope | null {
  const failed = typeof value['exitCode'] === 'number' && value['exitCode'] !== 0;
  const streams = STREAMS.flatMap((key) => {
    const text = value[key];
    const short = typeof text === 'string' ? shrinkStream(text, opts, note, failed) : null;
    return short === null ? [] : [[key, short] as const];
  });
  return streams.length ? { ...value, ...Object.fromEntries(streams) } : null;
}

function shrinkString(text: string, opts: ShrinkOptions, note: Note): string | null {
  const wrapped = readEnvelopes(text);
  if (!wrapped) return shrinkStream(text, opts, note);
  let changed = false;
  const parts = wrapped.parts.map(({ value, source }) => {
    const short = shrinkEnvelope(value, opts, note);
    if (!short) return source;
    changed = true;
    return `${/^\s*/.exec(source)![0]}${JSON.stringify(short)}`;
  });
  return changed ? `${parts.join('')}${wrapped.tail}` : null;
}

/**
 * Makes a long text short. The start, the end and the lines with error words stay while they are in the limit.
 * In a shell result in JSON, it makes only the streams short and keeps the other fields and the text after the JSON.
 *
 * @param text - A tool result.
 * @param opts - The shrink options.
 * @returns The short text, or null when the text stays.
 */
export function shrinkText(text: string, opts: ShrinkOptions = DEFAULTS): string | null {
  return shrinkString(text, opts, () => '');
}

const originalNote = (session: string, cwd?: string): Note => (text) => {
  const file = store(session, text, cwd);
  return file && `${MARK} original (${text.length} chars): ${file}`;
};

/**
 * Makes a long text short and keeps the full text on disk. It does not change a text that is short.
 *
 * @param session - The session of the agent.
 * @param text - The full text.
 * @param opts - The shrink options.
 * @param cwd - The working folder of the agent.
 * @returns The short text, or null when the text stays. The path of the full text is on the last line. In a shell result in JSON, each short stream has its own path.
 */
export function shrinkWithOriginal(session: string, text: string, opts: ShrinkOptions = DEFAULTS, cwd?: string): string | null {
  return shrinkString(text, opts, originalNote(session, cwd));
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
    const short = shrinkWithOriginal(session, value, opts, cwd);
    return short === null ? { value, changed: false } : { value: short as T, changed: true };
  }
  if (isEnvelope(value)) {
    const short = shrinkEnvelope(value, opts, originalNote(session, cwd));
    return short ? { value: short as T, changed: true } : { value, changed: false };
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

/**
 * Tells if a tool call reads a full text that mumble keeps on disk. The result of such a call must not be cut again.
 *
 * @param input - The input of the tool call.
 * @returns True when the input has the path of a full text.
 */
export function readsOriginal(input: unknown): boolean {
  return input !== undefined && ORIGINAL_FILE.test(JSON.stringify(input) ?? '');
}
