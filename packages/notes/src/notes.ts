import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, posix } from 'node:path';

/** The root of the gotcha tree, relative to the repo root. */
export const NOTES_DIR = '.agents/notes';

/** The maximum number of gotchas in one file of the tree. */
export const MAX_GOTCHAS = 12;

/** One gotcha: a trap in the files of one folder and one type, and its fix. */
export type Gotcha = { scope: string; type: string; text: string; date: string };

const LINE = /^- (.+?) \((\d{4}-\d{2}-\d{2})\)$/;

/**
 * Gives the type of a file for the gotcha tree.
 * @param path - A file path.
 * @returns `spec` for a test file, else the file extension, else `any`.
 */
export function typeOf(path: string): string {
  const name = basename(path);
  if (/\.(spec|test)\.[^.]+$/.test(name)) return 'spec';
  return extname(name).slice(1).toLowerCase() || 'any';
}

/**
 * Gives the file of the tree that holds the gotchas of one folder and one type.
 * @param scope - The folder, relative to the repo root. An empty text is the repo root.
 * @param type - The file type.
 * @returns The path of the file, relative to the repo root.
 */
export const fileOf = (scope: string, type: string) => posix.join(NOTES_DIR, scope, `${type}.md`);

/**
 * Reads the gotchas of one file of the tree.
 * @param text - The file text.
 * @param scope - The folder of the file.
 * @param type - The type of the file.
 * @returns The gotchas, in file sequence.
 */
export function parse(text: string, scope: string, type: string): Gotcha[] {
  return text.split('\n').flatMap((l) => {
    const m = LINE.exec(l.trim());
    return m?.[1] && m[2] ? [{ scope, type, text: m[1], date: m[2] }] : [];
  });
}

/**
 * Writes the gotchas of one file of the tree.
 * @param gotchas - The gotchas of one folder and one type.
 * @param scope - The folder.
 * @param type - The type.
 * @returns The file text.
 */
export function serialize(gotchas: Gotcha[], scope: string, type: string): string {
  const files = type === 'any' ? 'all files' : `${type} files`;
  return `# Gotchas for ${files} in ${scope || 'the repo root'}\n\n${gotchas.map((g) => `- ${g.text} (${g.date})`).join('\n')}\n`;
}

function read(root: string, scope: string, type: string): Gotcha[] {
  const file = join(root, fileOf(scope, type));
  return existsSync(file) ? parse(readFileSync(file, 'utf8'), scope, type) : [];
}

function write(root: string, scope: string, type: string, gotchas: Gotcha[]): void {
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

function scopes(path: string): string[] {
  const parts = dirname(path).split('/').filter((p) => p && p !== '.');
  return ['', ...parts.map((_, i) => parts.slice(0, i + 1).join('/'))];
}

/** The default maximum number of gotchas that {@link select} gives. */
export const MAX_CONTEXT = 24;

/**
 * Selects the gotchas for some files: the gotchas of each folder above a file, for the type of the file and for all types.
 * Each round takes the next newest gotcha of each file, deepest folder first, until the limit.
 * @param root - The repo root.
 * @param paths - The files of the task. With no files, the gotchas of the repo root apply.
 * @param limit - The maximum number of gotchas.
 * @returns The gotchas, most specific and newest first, each text one time.
 */
export function select(root: string, paths: string[], limit = MAX_CONTEXT): Gotcha[] {
  const keys = new Set<string>();
  for (const p of paths.length ? paths : ['x']) for (const s of scopes(p)) for (const t of new Set([typeOf(p), 'any'])) keys.add(`${s}\0${t}`);
  const depth = (k: string) => (k.startsWith('\0') ? 0 : k.split('/').length);
  const files = [...keys].sort((a, b) => depth(b) - depth(a)).map((k) => read(root, ...(k.split('\0') as [string, string])).reverse());
  const seen = new Set<string>();
  const out: Gotcha[] = [];
  for (let i = 0; out.length < limit && files.some((f) => i < f.length); i++) {
    for (const g of files.flatMap((f) => f.slice(i, i + 1))) {
      if (out.length < limit && !seen.has(g.text)) out.push(g);
      seen.add(g.text);
    }
  }
  return out;
}

/**
 * Adds a gotcha to the tree. When the file has the same text, the gotcha moves to the end with the date of today.
 * When the file has {@link MAX_GOTCHAS} gotchas, the gotcha that was not added for the longest time goes out.
 * @param root - The repo root.
 * @param input - The text `<cause> -> <fix>`, a file or folder of the repo, an optional type and `folder` when the path is a folder that does not exist.
 * @returns The gotcha, the gotcha that went out, if any, and `refreshed` when the text was in the file.
 */
export function add(root: string, input: { text: string; path: string; type?: string; folder?: boolean }): { gotcha: Gotcha; dropped?: Gotcha; refreshed?: boolean } {
  const text = input.text.replace(/\s+/g, ' ').trim();
  if (!/\S\s*->\s*\S/.test(text)) throw new Error('write the gotcha as "<cause> -> <fix>"');
  const path = input.path.replace(/^\.\/?/, '').replace(/\/$/, '');
  const folder = !path || input.folder === true || input.path.endsWith('/') || (existsSync(join(root, path)) && statSync(join(root, path)).isDirectory());
  const scope = folder ? path : dirname(path) === '.' ? '' : dirname(path);
  const type = input.type ?? (folder ? 'any' : typeOf(path));
  const now = read(root, scope, type);
  const gotcha: Gotcha = { scope, type, text, date: new Date().toISOString().slice(0, 10) };
  const refreshed = now.some((g) => g.text === text);
  const next = [...now.filter((g) => g.text !== text), gotcha];
  const dropped = next.length > MAX_GOTCHAS ? next.shift() : undefined;
  write(root, scope, type, next);
  return { gotcha, ...(dropped ? { dropped } : {}), ...(refreshed ? { refreshed } : {}) };
}

/**
 * Removes the gotchas whose text contains some words.
 * @param root - The repo root.
 * @param file - The file of the tree, relative to the repo root.
 * @param words - A part of the gotcha text.
 * @returns The number of removed gotchas.
 */
export function remove(root: string, file: string, words: string): number {
  const rel = file.startsWith(NOTES_DIR) ? posix.relative(NOTES_DIR, file) : file;
  const scope = dirname(rel) === '.' ? '' : dirname(rel);
  const type = basename(rel, '.md');
  const now = read(root, scope, type);
  const next = now.filter((g) => !g.text.includes(words));
  write(root, scope, type, next);
  return now.length - next.length;
}

/**
 * Gives the deepest folder that holds all files.
 * @param paths - Files of the repo.
 * @returns The common folder, or an empty text for the repo root.
 */
export function commonScope(paths: string[]): string {
  const lists = paths.map((p) => scopes(p));
  const first = lists[0] ?? [''];
  return [...first].reverse().find((s) => lists.every((l) => l.includes(s))) ?? '';
}

/**
 * Stores the lesson of a worker: one gotcha for each type of the changed files, in their common folder.
 * @param root - The repo root.
 * @param lesson - The changed files and the text `<cause> -> <fix>`.
 * @returns The new gotchas.
 */
export function learn(root: string, lesson: { paths: string[]; text: string }): Gotcha[] {
  const byType = new Map<string, string[]>();
  for (const p of lesson.paths.filter((x) => !x.startsWith(`${NOTES_DIR}/`))) byType.set(typeOf(p), [...(byType.get(typeOf(p)) ?? []), p]);
  return [...byType].map(([type, files]) => add(root, { text: lesson.text, path: commonScope(files), type, folder: true }).gotcha);
}

/**
 * Formats gotchas as context lines for an agent.
 * @param gotchas - The gotchas to show.
 * @returns One line for each gotcha.
 */
export function format(gotchas: Gotcha[]): string[] {
  return gotchas.map((g) => `- gotcha (${g.scope || '.'}, ${g.type}): ${g.text}`);
}
