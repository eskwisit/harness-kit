/** The result of a tool as an object with its text in one or more of the {@link STREAMS}. */
export type Envelope = Record<string, unknown>;

/** The shell results at the start of a text and the text after them. */
export type Wrapped = { parts: { value: Envelope; source: string }[]; tail: string };

/** The fields of a tool result that hold long text. */
export const STREAMS = ['stdout', 'stderr', 'content', 'output'] as const;

/**
 * Tells if a value is a tool result with its text in a field.
 *
 * @param value - The value.
 * @returns True when the value is an object with a string in one of the {@link STREAMS}.
 */
export function isEnvelope(value: unknown): value is Envelope {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return STREAMS.some((key) => typeof (value as Envelope)[key] === 'string');
}

function objectEnd(text: string, start: number): number {
  let depth = 0;
  let quoted = false;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '\\') i++;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === '{') depth++;
    else if (char === '}' && --depth === 0) return i + 1;
  }
  return -1;
}

function parseObject(source: string): unknown {
  try {
    return JSON.parse(source);
  } catch {
    return null;
  }
}

/**
 * Reads the shell results in JSON at the start of a text.
 *
 * @param text - A tool result.
 * @returns The shell results and the text after them, or null when the text does not start with a shell result.
 */
export function readEnvelopes(text: string): Wrapped | null {
  const parts: Wrapped['parts'] = [];
  let from = 0;
  for (;;) {
    const start = from + /^\s*/.exec(text.slice(from))![0].length;
    const end = text[start] === '{' ? objectEnd(text, start) : -1;
    const value = end === -1 ? null : parseObject(text.slice(start, end));
    if (!isEnvelope(value)) break;
    parts.push({ value, source: text.slice(from, end) });
    from = end;
  }
  return parts.length ? { parts, tail: text.slice(from) } : null;
}
