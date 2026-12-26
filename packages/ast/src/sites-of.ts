import type ts from 'typescript';
import type { MarkerSite } from '@eskwisit/core';
import { loadTypescript } from './load-typescript.ts';

/** One part of a code file that can hold a bypass marker: its kind, its text and its start position. */
export type Site = { site: MarkerSite; text: string; pos: number };

/**
 * Finds the comments, the strings, the calls and the `any` types of a syntax tree.
 * @param source - The syntax tree.
 * @returns The sites, each comment one time.
 */
export function sitesOf(source: ts.SourceFile): Site[] {
  const ts = loadTypescript();
  const text = source.text;
  const out: Site[] = [];
  const seen = new Set<number>();
  const comments = (pos: number) => {
    for (const r of [...(ts.getLeadingCommentRanges(text, pos) ?? []), ...(ts.getTrailingCommentRanges(text, pos) ?? [])]) {
      if (seen.has(r.pos)) continue;
      seen.add(r.pos);
      out.push({ site: 'comment', text: text.slice(r.pos, r.end), pos: r.pos });
    }
  };
  const visit = (node: ts.Node) => {
    comments(node.getFullStart());
    comments(node.getEnd());
    const site = siteOf(node);
    if (site) out.push(site);
    ts.forEachChild(node, visit);
  };
  visit(source);
  comments(source.endOfFileToken.getFullStart());
  return out;
}

function siteOf(node: ts.Node): Site | null {
  const ts = loadTypescript();
  if (ts.isStringLiteral(node) || ts.isTemplateLiteralToken(node) || ts.isJsxText(node)) return { site: 'string', text: node.getText(), pos: node.getStart() };
  if (ts.isCallExpression(node)) return { site: 'call', text: `${node.expression.getText()}(`, pos: node.getStart() };
  if (node.kind === ts.SyntaxKind.AnyKeyword) return { site: 'any', text: 'any', pos: node.getStart() };
  return null;
}
