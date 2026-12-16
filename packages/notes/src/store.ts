import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileOf, NOTES_DIR, parse, serialize, type Gotcha } from './gotcha.ts';

/**
 * Reads the gotchas of one file of the tree.
 * @param root - The repo root.
 * @param scope - The folder.
 * @param type - The type.
 * @returns The gotchas, or none when the file does not exist.
 */
export function read(root: string, scope: string, type: string): Gotcha[] {
  const file = join(root, fileOf(scope, type));
  return existsSync(file) ? parse(readFileSync(file, 'utf8'), scope, type) : [];
}

/**
 * Writes the gotchas of one file of the tree. No gotchas delete the file.
 * @param root - The repo root.
 * @param scope - The folder.
 * @param type - The type.
 * @param gotchas - The gotchas of the file.
 */
export function write(root: string, scope: string, type: string, gotchas: Gotcha[]): void {
  const file = join(root, fileOf(scope, type));
  if (!gotchas.length) {
    rmSync(file, { force: true });
    return;
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, serialize(gotchas, scope, type));
}

/**
 * Reads the full gotcha tree of a repo.
 * @param root - The repo root.
 * @returns All gotchas, sorted by folder and type.
 */
export function list(root: string): Gotcha[] {
  const base = join(root, NOTES_DIR);
  if (!existsSync(base)) return [];
  const files = readdirSync(base, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md')).sort();
  return files.flatMap((f) => read(root, dirname(f) === '.' ? '' : dirname(f).split('\\').join('/'), basename(f, '.md')));
}
