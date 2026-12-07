import { dirname, basename, extname, matchesGlob } from 'node:path';
import ts from 'typescript';
import { finding, type Check, type Finding } from './types.ts';

export function keysOf(path: string, text: string): string[] {
  if (path.endsWith('.json')) return flatten(JSON.parse(text) as object);
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const exported = source.statements.find(ts.isExportAssignment);
  const literal = exported ? unwrap(exported.expression) : undefined;
  return literal && ts.isObjectLiteralExpression(literal) ? walk(literal, '') : [];
}

function unwrap(node: ts.Expression): ts.Expression {
  return ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)
    ? unwrap(node.expression)
    : node;
}

function walk(node: ts.ObjectLiteralExpression, prefix: string): string[] {
  return node.properties.flatMap((p) => {
    if (!ts.isPropertyAssignment(p)) return [];
    const key = `${prefix}${p.name.getText().replace(/^['"]|['"]$/g, '')}`;
    const value = unwrap(p.initializer);
    return ts.isObjectLiteralExpression(value) ? walk(value, `${key}.`) : [key];
  });
}

function flatten(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? flatten(v as object, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

const isLang = (path: string) => !path.endsWith('.d.ts') && /^[a-z]{2}(-[A-Z]{2})?$/.test(basename(path, extname(path)));

export const i18n: Check = (input) => {
  const { files, reference } = input.profile.i18n;
  const touched = input.snap.changes.map((c) => c.path).filter((p) => matchesGlob(p, files) && isLang(p));
  const dirs = [...new Set(touched.map(dirname))];
  return dirs.flatMap((dir) => compare(input, dir, reference));
};

function compare(input: Parameters<Check>[0], dir: string, reference: string): Finding[] {
  const langs = input.list(dir).filter(isLang);
  const ref = langs.find((f) => basename(f, extname(f)) === reference);
  if (!ref) return [];
  const want = new Set(keysOf(ref, input.read(ref)));
  const roots = new Set([...want].map((k) => k.split('.')[0]));
  const single = input.profile.i18n.singleRoot && roots.size > 1 ? [finding('i18n', ref, `${roots.size} top-level keys, use one`)] : [];
  return [...single, ...langs.filter((f) => f !== ref).flatMap((f) => diffKeys(f, want, new Set(keysOf(f, input.read(f)))))];
}

function diffKeys(file: string, want: Set<string>, have: Set<string>): Finding[] {
  const missing = [...want].filter((k) => !have.has(k)).map((k) => finding('i18n', file, `missing key ${k}`));
  const extra = [...have].filter((k) => !want.has(k)).map((k) => finding('i18n', file, `unknown key ${k}`));
  return [...missing, ...extra];
}
