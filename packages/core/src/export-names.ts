import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import ts from 'typescript';

const resolveModule = (from: string, spec: string): string | null => {
  const base = resolve(dirname(from), spec);
  const candidates = [`${base}.ts`, join(base, 'index.ts'), base];
  return candidates.find((c) => existsSync(c) && statSync(c).isFile()) ?? null;
};

export function exportNames(file: string, seen = new Set<string>()): string[] {
  if (seen.has(file) || !existsSync(file)) return [];
  seen.add(file);
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  return [...new Set(source.statements.flatMap((s) => namesOf(file, s, seen)))];
}

function namesOf(file: string, s: ts.Statement, seen: Set<string>): string[] {
  if (ts.isExportDeclaration(s)) {
    if (s.exportClause && ts.isNamedExports(s.exportClause)) return s.exportClause.elements.map((e) => e.name.text);
    const spec = s.moduleSpecifier && ts.isStringLiteral(s.moduleSpecifier) ? s.moduleSpecifier.text : null;
    const target = spec?.startsWith('.') ? resolveModule(file, spec) : null;
    return target ? exportNames(target, seen) : [];
  }
  const exported = ts.canHaveModifiers(s) && ts.getModifiers(s)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
  if (!exported) return [];
  if (ts.isVariableStatement(s)) return s.declarationList.declarations.map((d) => d.name.getText());
  const named = s as ts.Statement & { name?: ts.Identifier };
  return named.name ? [named.name.text] : [];
}
