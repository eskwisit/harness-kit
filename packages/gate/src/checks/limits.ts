import type ts from 'typescript';
import { git, llmMarkdown } from '@eskwisit/core';
import type { Limits } from '@eskwisit/core';
import { loadTypescript } from '../load-typescript.ts';
import { finding, live, type Check, type Finding } from './types.ts';

export function kindOf(path: string): keyof Limits | null {
  if (/\.(spec|test|cy)\.ts$/.test(path)) return 'spec';
  if (/\.d\.ts$|\/i18n\//.test(path)) return null;
  if (/\.(c|m)?[jt]sx?$/.test(path)) return 'ts';
  if (path.endsWith('.html')) return 'html';
  if (/\.s?css$/.test(path)) return 'scss';
  if (llmMarkdown(path)) return 'llm';
  if (path.endsWith('.md')) return 'md';
  return null;
}

const count = (text: string) => (text.endsWith('\n') ? text.split('\n').length - 1 : text.split('\n').length);

export const limits: Check = (input) =>
  live(input).flatMap(({ path, status }) => {
    const kind = kindOf(path);
    if (!kind) return [];
    const text = input.read(path);
    const max = input.profile.limits[kind];
    const lines = count(text);
    const grew = status === 'A' || lines > count(baseText(input, path));
    const file = lines > max && grew ? [finding('limits', path, `${lines} lines, max ${max} for ${kind}: split it`)] : [];
    const fns = kind === 'ts' || kind === 'spec' ? functions(path, text, input.profile.limits.fn, input) : [];
    return [...file, ...fns];
  });

function baseText(input: Parameters<Check>[0], path: string): string {
  try {
    return git(input.profile.root, ['show', `${input.snap.base}:${path}`]);
  } catch {
    return '';
  }
}

function functions(path: string, text: string, max: number, input: Parameters<Check>[0]): Finding[] {
  const touched = new Set((input.snap.added.get(path) ?? []).map((a) => a.line));
  const ts = loadTypescript();
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const out: Finding[] = [];
  const visit = (node: ts.Node) => {
    if (isFunction(node) && !isSpecBlock(node)) {
      const start = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
      const end = source.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
      const size = end - start + 1;
      const changed = [...touched].some((l) => l >= start && l <= end);
      if (size > max && changed) out.push(finding('limits', path, `function has ${size} lines, max ${max}: split it`, start));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return out;
}

function isFunction(node: ts.Node): boolean {
  const ts = loadTypescript();
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isArrowFunction(node) ||
    ts.isFunctionExpression(node) ||
    ts.isConstructorDeclaration(node) ||
    ts.isGetAccessor(node) ||
    ts.isSetAccessor(node)
  );
}

function isSpecBlock(node: ts.Node): boolean {
  const ts = loadTypescript();
  const call = node.parent;
  if (!call || !ts.isCallExpression(call)) return false;
  const callee = call.expression.getText();
  return /^(describe|it|test|beforeEach|afterEach|beforeAll|afterAll)$/.test(callee);
}
