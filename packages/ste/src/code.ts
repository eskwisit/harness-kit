import { checkProse, type SteIssue, type SteOptions } from './check.ts';

const CODE_FILE = /\.(c|m)?(j|t)sx?$/;
const DOC = /\/\*\*([\s\S]*?)\*\//g;
const TAG = /^@(\w+)\s*(?:\{[^}]*\}\s*)?/;
const NAMED = new Set(['param', 'arg', 'argument', 'property', 'prop', 'template', 'typeParam']);
const PROSE_TAGS = new Set(['param', 'arg', 'argument', 'property', 'prop', 'template', 'typeParam', 'returns', 'return', 'throws', 'deprecated', 'remarks']);

type Part = { line: number; lines: string[] };

/**
 * Tells if the path is a code file, so that only its doc comments are prose.
 * @param path - The path of the file.
 * @returns True for a JavaScript or TypeScript file.
 */
export function isCodeFile(path: string): boolean {
  return CODE_FILE.test(path);
}

function tagText(line: string): string | null {
  const m = TAG.exec(line);
  if (!m) return line;
  if (!PROSE_TAGS.has(m[1]!)) return null;
  const rest = line.slice(m[0].length);
  return NAMED.has(m[1]!) ? rest.replace(/^\[?[\w.$]+(?:=[^\]]*)?\]?\s*(?:-\s*)?/, '') : rest;
}

function parts(source: string): Part[] {
  const out: Part[] = [];
  for (const m of source.matchAll(DOC)) {
    const first = source.slice(0, m.index).split('\n').length;
    let part: Part | null = null;
    m[1]!.split('\n').forEach((raw, i) => {
      const line = raw.replace(/^\s*\*?\s?/, '').trim();
      if (line.startsWith('@') || !part) out.push((part = { line: first + i, lines: [] }));
      const text = line.startsWith('@') ? tagText(line) : line;
      if (text === null) part = { line: first + i, lines: [] };
      else part.lines.push(text);
    });
  }
  return out.filter((p) => p.lines.some(Boolean));
}

/**
 * Checks the doc comments of a code file against ASD-STE100. The code, the tag names and the parameter names are not prose.
 * @param source - The text of the code file.
 * @param opts - The lexicon and the terms.
 * @param only - When given, only the sentences on these lines are checked.
 * @returns The issues, with the line numbers of the file.
 */
export function checkCode(source: string, opts: SteOptions, only?: Set<number>): SteIssue[] {
  return parts(source).flatMap((p) => {
    const shifted = only && new Set([...only].map((l) => l - p.line + 1));
    return checkProse(p.lines.join('\n'), opts, shifted).map((i) => ({ ...i, line: i.line + p.line - 1 }));
  });
}
