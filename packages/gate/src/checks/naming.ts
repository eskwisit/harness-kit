import { basename } from 'node:path';
import { loadTypescript } from '../load-typescript.ts';
import { finding, type Check, type Finding } from './types.ts';

const SKIP = /(\.spec|\.test|\.d|\.cy|\.config)\.ts$|\/i18n\/|(^|\/)(index|main|test-setup|polyfills)\.ts$/;
const GROUP = /-(model|models|constants|types|routes|config|tokens|providers|mocks)$/;
const OLD_SUFFIX = /(Component|Module)$/;

export const kebab = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .replace(/_/g, '-')
    .toLowerCase();

export const naming: Check = (input) =>
  input.snap.changes
    .filter((c) => c.status === 'A' && c.path.endsWith('.ts') && !SKIP.test(c.path))
    .flatMap((c) => check(c.path, input.read(c.path)));

function check(path: string, text: string): Finding[] {
  const base = basename(path, '.ts');
  if (base.includes('.')) return [finding('naming', path, `use hyphens, not a dot suffix: ${base.replace(/\./g, '-')}.ts`)];
  const exported = exportsOf(path, text);
  const cls = exported.find((e) => e.kind === 'class');
  if (cls && OLD_SUFFIX.test(cls.name)) return [finding('naming', path, `remove the ${OLD_SUFFIX.exec(cls.name)?.[1]} suffix from ${cls.name}`)];
  const main = cls ?? (exported.length === 1 ? exported[0] : undefined);
  if (!main || GROUP.test(base)) return [];
  return kebab(main.name) === base ? [] : [finding('naming', path, `file name must be ${kebab(main.name)}.ts for ${main.name}`)];
}

function exportsOf(path: string, text: string): { name: string; kind: string }[] {
  const ts = loadTypescript();
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  return source.statements.flatMap((s) => {
    const exported = ts.canHaveModifiers(s) && ts.getModifiers(s)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (!exported) return [];
    if (ts.isClassDeclaration(s) && s.name) return [{ name: s.name.text, kind: 'class' }];
    if (ts.isFunctionDeclaration(s) && s.name) return [{ name: s.name.text, kind: 'function' }];
    if (ts.isVariableStatement(s)) return s.declarationList.declarations.map((d) => ({ name: d.name.getText(), kind: 'const' }));
    return [];
  });
}
