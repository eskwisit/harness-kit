import type ts from 'typescript';
import { loadTypescript } from './load-typescript.ts';

const MAX_CACHED = 200;
const cache = new Map<string, ts.SourceFile>();

/**
 * Parses a JavaScript or TypeScript file into its syntax tree, one time for each text of each path.
 * @param path - The file path. Its extension sets the script kind, for example TSX.
 * @param text - The text of the file.
 * @returns The syntax tree, with the parent of each node.
 */
export function parse(path: string, text: string): ts.SourceFile {
  const hit = cache.get(path);
  if (hit && hit.text === text) return hit;
  if (cache.size >= MAX_CACHED) cache.clear();
  const ts = loadTypescript();
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  cache.set(path, source);
  return source;
}

/**
 * Gives the line of a position in a syntax tree.
 * @param source - The syntax tree.
 * @param pos - The position in the text.
 * @returns The line, from 1.
 */
export const lineAt = (source: ts.SourceFile, pos: number): number => source.getLineAndCharacterOfPosition(pos).line + 1;
