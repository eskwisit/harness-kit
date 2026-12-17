import { existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { causeOf, evictIndex, locate, MAX_GOTCHAS, NOTES_DIR, typeOf, type Gotcha } from './gotcha.ts';
import { link } from './signatures.ts';
import { read, write } from './store.ts';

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
 * Adds a gotcha to the tree. When the file has a gotcha with the same cause, no line is new: the gotcha moves to the end with the date of today, the new fix text and 1 more seen count.
 * When the file has {@link MAX_GOTCHAS} gotchas, the gotcha with the lowest seen count goes out, the oldest first.
 * @param root - The repo root.
 * @param input - The text `<cause> -> <fix>`, a file or folder of the repo, an optional type, an optional gate error signature and `folder` when the path is a folder that does not exist.
 * @returns The gotcha, the gotcha that went out, if any, and `refreshed` when the cause was in the file.
 */
export function add(root: string, input: { text: string; path: string; type?: string; folder?: boolean; sig?: string }): { gotcha: Gotcha; dropped?: Gotcha; refreshed?: boolean } {
  const text = input.text.replace(/\s+/g, ' ').trim();
  const isRule = input.type === 'rules';
  if (isRule ? !/^[a-z0-9][\w.-]*: \S/.test(text) : !/\S\s*->\s*\S/.test(text)) throw new Error(isRule ? 'write the rule as "<rule-id>: <text>" or "<rule-id>: off"' : 'write the gotcha as "<cause> -> <fix>"');
  const path = input.path.replace(/^\.\/?/, '').replace(/\/$/, '');
  const folder = !path || input.folder === true || input.path.endsWith('/') || (existsSync(join(root, path)) && statSync(join(root, path)).isDirectory());
  const scope = folder ? path : dirname(path) === '.' ? '' : dirname(path);
  const type = input.type ?? (folder ? 'any' : typeOf(path));
  const now = read(root, scope, type);
  const key = (t: string) => (isRule ? (t.split(':')[0] ?? '').trim() : causeOf(t));
  const same = now.find((g) => key(g.text) === key(text));
  const gotcha: Gotcha = { scope, type, text, date: new Date().toISOString().slice(0, 10), seen: (same?.seen ?? 0) + 1 };
  const next = [...now.filter((g) => g !== same), gotcha];
  const dropped = next.length > MAX_GOTCHAS ? next.splice(evictIndex(next.slice(0, -1)), 1)[0] : undefined;
  write(root, scope, type, next);
  if (input.sig) link(root, input.sig, gotcha);
  return { gotcha, ...(dropped ? { dropped } : {}), ...(same ? { refreshed: true } : {}) };
}

/**
 * Removes the gotchas whose text contains some words.
 * @param root - The repo root.
 * @param file - The file of the tree, relative to the repo root.
 * @param words - A part of the gotcha text.
 * @returns The number of removed gotchas.
 */
export function remove(root: string, file: string, words: string): number {
  const { scope, type } = locate(file);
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
 * @param lesson - The changed files, the text `<cause> -> <fix>` and an optional gate error signature.
 * @returns The new gotchas.
 */
export function learn(root: string, lesson: { paths: string[]; text: string; sig?: string }): Gotcha[] {
  const byType = new Map<string, string[]>();
  for (const p of lesson.paths.filter((x) => !x.startsWith(`${NOTES_DIR}/`))) byType.set(typeOf(p), [...(byType.get(typeOf(p)) ?? []), p]);
  return [...byType].map(([type, files], i) => add(root, { text: lesson.text, path: commonScope(files), type, folder: true, ...(lesson.sig && i === 0 ? { sig: lesson.sig } : {}) }).gotcha);
}

/**
 * Formats gotchas as context lines for an agent.
 * @param gotchas - The gotchas to show.
 * @returns One line for each gotcha.
 */
export function format(gotchas: Gotcha[]): string[] {
  return gotchas.map((g) => `- gotcha (${g.scope || '.'}, ${g.type}): ${g.text}`);
}
