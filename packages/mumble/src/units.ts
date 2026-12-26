import { MARK } from './voice.ts';

/** One or more lines of the original text and the text that stands for them. The line numbers start at 1. */
export type Unit = { text: string; from: number; to: number };

const PASS_LINE = /^\s*(✔|✓|ok \d)/;
const SUMMARY = /^\s*(ℹ (tests|suites|pass|fail|cancelled|skipped|todo|duration_ms) \d|Test Files\s+\d|Tests:?\s+\d|Test Suites:|\d+ passing\b|\d+ pending\b|# (tests|pass|fail) \d)/;
const PASSED = /ℹ pass [1-9]|\b\d+ passed\b|\b\d+ passing\b|# pass [1-9]/;
const FAILED = /ℹ fail [1-9]|\b[1-9]\d* failed\b|\b[1-9]\d* failing\b|# fail [1-9]|✖|\bFAIL\b|^not ok\b/m;
const MIN_PASS_LINES = 10;
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;?]*[ -/]*[@-~]`, 'g');

/**
 * Divides a text into lines.
 *
 * @param text - The text.
 * @returns One unit for each line.
 */
export function toUnits(text: string): Unit[] {
  return text.split('\n').map((line, i) => ({ text: line, from: i + 1, to: i + 1 }));
}

/**
 * Writes units as text.
 *
 * @param units - The units.
 * @returns The text.
 */
export const unitText = (units: Unit[]) => units.map((u) => u.text).join('\n');

function foldRuns(units: Unit[], same: (a: Unit, b: Unit) => boolean, fold: (run: Unit[]) => Unit[]): Unit[] {
  const out: Unit[] = [];
  for (let i = 0; i < units.length; ) {
    let end = i + 1;
    while (end < units.length && same(units[i]!, units[end]!)) end++;
    out.push(...fold(units.slice(i, end)));
    i = end;
  }
  return out;
}

/**
 * Replaces the lines of passing tests with a count. All other lines stay.
 *
 * @param units - The lines of a text.
 * @returns The new units, or null when the text is not the log of a passing test run.
 */
export function foldPassingTests(units: Unit[]): Unit[] | null {
  const passes = units.filter((u) => PASS_LINE.test(u.text)).length;
  if (passes < MIN_PASS_LINES || !units.some((u) => SUMMARY.test(u.text))) return null;
  const rest = unitText(units.filter((u) => !PASS_LINE.test(u.text)));
  if (!PASSED.test(rest) || FAILED.test(rest)) return null;
  return foldRuns(
    units,
    (a, b) => PASS_LINE.test(a.text) && PASS_LINE.test(b.text),
    (run) => (run.length < 3 ? run : [{ text: `${MARK} ${run.length} lines of passing tests elided`, from: run[0]!.from, to: run.at(-1)!.to }]),
  );
}

const lastText = (line: string) => line.slice(line.lastIndexOf('\r') + 1);

/**
 * Removes noise that has no facts: colors, progress text that a later text replaces, and equal lines that follow each other.
 *
 * @param units - The lines of a text.
 * @returns The new units. A count replaces the equal lines.
 */
export function withoutNoise(units: Unit[]): Unit[] {
  const clean = units.map((u) => ({ ...u, text: lastText(u.text.replace(ANSI, '').replace(/\r+$/, '')) }));
  return foldRuns(
    clean,
    (a, b) => a.text === b.text,
    (run) => {
      const first = run[0]!;
      const mark = { text: `${MARK} the line above occurs ${run.length - 1} more times`, from: first.from + 1, to: run.at(-1)!.to };
      return (first.text.length + 1) * (run.length - 1) > mark.text.length ? [first, mark] : run;
    },
  );
}
