import type ts from 'typescript';
import { loadTypescript } from '../load-typescript.ts';
import { attachedJsdoc } from './jsdoc.ts';
import { finding, live, type Check, type Finding } from './types.ts';

const ALLOWED = [/^\/\/\/\s*<reference\s/, /^#!/];
const TS_FILE = /\.(c|m)?[jt]sx?$/;

export const comments: Check = (input) =>
  live(input).flatMap(({ path }) => {
    const text = input.read(path);
    if (TS_FILE.test(path)) return scanTs(path, text);
    if (path.endsWith('.html')) return scanPattern(path, text, /<!--/g);
    if (/\.(s?css|less)$/.test(path)) return scanCss(path, text);
    return [];
  });

function lineOf(text: string, pos: number): number {
  let n = 1;
  for (let i = 0; i < pos; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}

function scanTs(path: string, text: string): Finding[] {
  const ts = loadTypescript();
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const seen = new Map<number, string>();
  const collect = (pos: number) => {
    for (const r of [...(ts.getLeadingCommentRanges(text, pos) ?? []), ...(ts.getTrailingCommentRanges(text, pos) ?? [])]) {
      seen.set(r.pos, text.slice(r.pos, r.end));
    }
  };
  const visit = (node: ts.Node) => {
    collect(node.getFullStart());
    collect(node.getEnd());
    ts.forEachChild(node, visit);
  };
  visit(source);
  collect(source.endOfFileToken.getFullStart());
  const docs = attachedJsdoc(source);
  return [...seen]
    .filter(([pos, body]) => !ALLOWED.some((re) => re.test(body)) && !(body.startsWith('/**') && docs.has(pos)))
    .sort(([a], [b]) => a - b)
    .map(([pos]) => finding('comments', path, 'comment found: remove it. Only a JSDoc on an exported declaration or a public method is allowed', lineOf(text, pos)));
}

function scanPattern(path: string, text: string, re: RegExp): Finding[] {
  return [...text.matchAll(re)].map((m) =>
    finding('comments', path, 'comment found: remove it', lineOf(text, m.index ?? 0)),
  );
}

function scanCss(path: string, text: string): Finding[] {
  const out: Finding[] = [];
  let quote = '';
  let paren = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    else if (c === '(') paren++;
    else if (c === ')') paren = Math.max(0, paren - 1);
    else if (c === '/' && (text[i + 1] === '*' || (text[i + 1] === '/' && paren === 0))) {
      out.push(finding('comments', path, 'comment found: remove it', lineOf(text, i)));
      i = skip(text, i);
    }
  }
  return out;
}

function skip(text: string, i: number): number {
  const end = text[i + 1] === '*' ? text.indexOf('*/', i + 2) + 1 : text.indexOf('\n', i);
  return end <= 0 ? text.length : end;
}
