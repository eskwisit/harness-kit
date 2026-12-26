/** The result of a shell command as an object with the text of `stdout`, `stderr` or the two. */
export type Envelope = Record<string, unknown>;

/** The shell results at the start of a text and the text after them. */
export type Wrapped = { parts: { value: Envelope; source: string }[]; tail: string };

/** The fields of a shell result that hold long text. */
export const STREAMS = ['stdout', 'stderr'] as const;

/**
 * Tells if a value is the result of a shell command.
 *
 * @param value - The value.
 * @returns True when the value is an object with a string in `stdout` or `stderr`.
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

/**
 * Writes shell results as text with real line breaks.
 *
 * @param wrapped - The shell results and the text after them.
 * @returns For each result, one JSON line with the short fields and then each stream below its name. The text after the results comes last.
 */
export function readable({ parts, tail }: Wrapped): string {
  const blocks = parts.flatMap(({ value }) => {
    const streams = STREAMS.filter((key) => typeof value[key] === 'string' && value[key]);
    const fields = Object.fromEntries(Object.entries(value).filter(([key]) => !streams.some((s) => s === key)));
    return [JSON.stringify(fields), ...streams.map((key) => `--- ${key} ---\n${String(value[key])}`)];
  });
  return [...blocks, ...(tail.trim() ? [`--- text after the result ---\n${tail.trimStart()}`] : [])].join('\n');
}
