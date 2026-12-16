import { basename, dirname, extname, posix } from 'node:path';

/** The root of the gotcha tree, relative to the repo root. */
export const NOTES_DIR = '.agents/notes';

/** The maximum number of gotchas in one file of the tree. */
export const MAX_GOTCHAS = 12;

/** The number of times a gotcha is seen from which it is a candidate for a lint rule or a test. */
export const PROMOTE_AT = 3;

/** One gotcha: a trap in the files of one folder and one type, and its fix. `seen` counts how many times the trap came back. */
export type Gotcha = { scope: string; type: string; text: string; date: string; seen: number };

const LINE = /^- (.+?) \((\d{4}-\d{2}-\d{2})(?:, seen (\d+))?\)$/;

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
 * Gives the folder and the type of a file of the tree.
 * @param file - The file, relative to the repo root or to the tree.
 * @returns The folder and the type.
 */
export function locate(file: string): { scope: string; type: string } {
  const rel = file.startsWith(NOTES_DIR) ? posix.relative(NOTES_DIR, file) : file;
  return { scope: dirname(rel) === '.' ? '' : dirname(rel), type: basename(rel, '.md') };
}

/**
 * Gives the cause of a gotcha: the text before `->`, with no case and no extra spaces.
 * @param text - The text `<cause> -> <fix>`.
 * @returns The normalized cause.
 */
export const causeOf = (text: string): string => (text.split('->')[0] ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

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
    return m?.[1] && m[2] ? [{ scope, type, text: m[1], date: m[2], seen: m[3] ? Number(m[3]) : 1 }] : [];
  });
}

/**
 * Writes the gotchas of one file of the tree. A gotcha that was seen more than one time has `, seen <n>` after the date.
 * @param gotchas - The gotchas of one folder and one type.
 * @param scope - The folder.
 * @param type - The type.
 * @returns The file text.
 */
export function serialize(gotchas: Gotcha[], scope: string, type: string): string {
  const files = type === 'any' ? 'all files' : `${type} files`;
  const line = (g: Gotcha) => `- ${g.text} (${g.date}${g.seen > 1 ? `, seen ${g.seen}` : ''})`;
  return `# Gotchas for ${files} in ${scope || 'the repo root'}\n\n${gotchas.map(line).join('\n')}\n`;
}

/**
 * Finds the gotcha to drop from a full file: the lowest seen count, then the oldest.
 * @param gotchas - The gotchas of a file, oldest first.
 * @returns The index of the gotcha to drop.
 */
export function evictIndex(gotchas: Gotcha[]): number {
  return gotchas.reduce((best, g, i) => (g.seen < (gotchas[best]?.seen ?? Infinity) ? i : best), 0);
}
