import { BYPASS_MARKERS, CODE_FILE, finding, type BypassMarker, type Check, type Finding } from '@eskwisit/core';
import { lineAt, parse } from './parse.ts';
import { sitesOf, type Site } from './sites-of.ts';

type Line = { line: number; text: string };

/**
 * Finds the bypass markers on the added lines. In a code file, a marker counts only in its part of the syntax tree:
 * a lint disable in a comment, `.only` in a call, `--no-verify` in a string and `any` as a type. In other files, each line counts.
 * @param input - The check input.
 * @returns One finding for each marker on an added line.
 */
export const bypass: Check = (input) =>
  [...input.snap.added].flatMap(([path, lines]) => (CODE_FILE.test(path) ? inCode(path, input.read(path), lines) : inText(path, lines)));

function inText(path: string, lines: Line[]): Finding[] {
  return lines.flatMap(({ line, text }) => BYPASS_MARKERS.filter((m) => !m.codeOnly && m.re.test(text)).map((m) => found(path, m, line)));
}

function inCode(path: string, text: string, lines: Line[]): Finding[] {
  const added = new Set(lines.map((a) => a.line));
  const source = parse(path, text);
  const out = new Map<string, Finding>();
  for (const site of sitesOf(source)) {
    for (const m of BYPASS_MARKERS.filter((m) => m.site === site.site)) {
      const at = matchAt(site, m);
      if (at === null) continue;
      const line = lineAt(source, at);
      if (added.has(line)) out.set(`${line}:${m.what}`, found(path, m, line));
    }
  }
  return [...out.values()].sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
}

function matchAt(site: Site, m: BypassMarker): number | null {
  if (m.site === 'any') return site.pos;
  const i = site.text.search(m.re);
  return i < 0 ? null : site.pos + i;
}

const found = (path: string, m: BypassMarker, line: number) => finding('bypass', path, `${m.what} is not allowed`, line);
