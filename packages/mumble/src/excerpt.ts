import { MARK } from './voice.ts';

/** Finds the words of an error, a warning or a failed check. It also finds them directly after an escaped line break. */
export const IMPORTANT = /(?:\b|(?<=\\[nrt]))(\w*(error|exception)s?|fail(ed|ure|s)?|warn(ing)?|denied|not found|cannot|unable|panic|traceback|assert(ion)?|expected|received|TS\d{4}|ERR!?)\b|✗|✘|×/i;

const WHOLE_LINE = 300;
const BEFORE = 100;
const AFTER = 200;
const MARK_COST = 45;

type Range = { start: number; end: number };

function around(text: string, index: number, limits: Range): Range {
  const lineStart = index === 0 ? 0 : text.lastIndexOf('\n', index - 1) + 1;
  const next = text.indexOf('\n', index);
  const lineEnd = next === -1 ? text.length : next;
  const whole = lineEnd - lineStart <= WHOLE_LINE;
  return {
    start: Math.max(limits.start, lineStart, whole ? 0 : index - BEFORE),
    end: Math.min(limits.end, lineEnd, whole ? lineEnd : index + AFTER),
  };
}

function importantRanges(text: string, limits: Range, budget: number): Range[] {
  const finder = new RegExp(IMPORTANT.source, 'gi');
  finder.lastIndex = limits.start;
  const ranges: Range[] = [];
  let left = budget;
  let from = limits.start;
  for (let match = finder.exec(text); match && match.index < limits.end && left > MARK_COST; match = finder.exec(text)) {
    const range = around(text, match.index, { start: from, end: limits.end });
    const cost = range.end - range.start + MARK_COST;
    from = Math.max(from, range.end);
    finder.lastIndex = Math.max(finder.lastIndex, range.end);
    if (cost > left || range.end <= range.start) continue;
    ranges.push(range);
    left -= cost;
  }
  return ranges;
}

/**
 * Cuts a long text by character. The start, the end and the important segments between them stay.
 *
 * @param text - The full text.
 * @param min - The size of the start and the end together. The important segments use at most 75% of this size.
 * @returns The short text, or null when the text has at most two times the size.
 */
export function headTail(text: string, min: number): string | null {
  if (text.length <= min * 2) return null;
  const half = Math.floor(min / 2);
  const limits = { start: half, end: text.length - half };
  const out = [text.slice(0, half)];
  let from = half;
  for (const range of importantRanges(text, limits, Math.floor(min * 0.75))) {
    if (range.start > from) out.push(`${MARK} ${range.start - from} characters elided`);
    out.push(text.slice(range.start, range.end));
    from = range.end;
  }
  if (limits.end > from) out.push(`${MARK} ${limits.end - from} characters elided`);
  out.push(text.slice(limits.end));
  return out.join('\n');
}
