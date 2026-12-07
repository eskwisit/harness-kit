import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, matchesGlob } from 'node:path';

/** The two kinds of note: a trap to avoid, or a choice that others must follow. */
export type Kind = 'gotcha' | 'decision';

/** One micro-note of the repo. */
export type Note = { slug: string; kind: Kind; title: string; paths: string[]; status: 'active' | 'retired'; by?: string; created: string; body: string };

/** The folder of the notes, relative to the repo root. */
export const NOTES_DIR = '.agents/notes';

const FOLDER: Record<Kind, string> = { gotcha: 'gotchas', decision: 'decisions' };

/**
 * Makes a file name slug from a title.
 * @param title - The title of the note.
 * @returns The lowercase words of the title, joined with hyphens.
 */
export function slugify(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
}

/**
 * Makes the notes folders of a repo.
 * @param root - The repo root.
 */
export function init(root: string): void {
  for (const f of Object.values(FOLDER)) mkdirSync(join(root, NOTES_DIR, f), { recursive: true });
}

/**
 * Reads all notes of a repo.
 * @param root - The repo root.
 * @returns The notes, gotchas first, sorted by slug.
 */
export function list(root: string): Note[] {
  return (Object.entries(FOLDER) as [Kind, string][]).flatMap(([kind, folder]) => {
    const dir = join(root, NOTES_DIR, folder);
    if (!existsSync(dir)) return [];
    return readdirSync(dir)
      .filter((f) => f.endsWith('.md'))
      .sort()
      .map((f) => parse(kind, f.slice(0, -3), readFileSync(join(dir, f), 'utf8')));
  });
}

/**
 * Reads one note file.
 * @param kind - The kind of the note.
 * @param slug - The file name of the note, without .md.
 * @param text - The text of the note file.
 * @returns The note.
 */
export function parse(kind: Kind, slug: string, text: string): Note {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  const head = Object.fromEntries((m?.[1] ?? '').split('\n').map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
  return {
    slug,
    kind,
    title: head['title'] ?? slug,
    paths: head['paths'] ? (JSON.parse(head['paths']) as string[]) : ['**'],
    status: head['status'] === 'retired' ? 'retired' : 'active',
    ...(head['by'] ? { by: head['by'] } : {}),
    created: head['created'] ?? '',
    body: (m?.[2] ?? text).trim(),
  };
}

/**
 * Writes a note as text with a front matter.
 * @param note - The note.
 * @returns The text of the note file.
 */
export function serialize(note: Note): string {
  const head = [`title: ${note.title}`, `paths: ${JSON.stringify(note.paths)}`, `status: ${note.status}`, ...(note.by ? [`by: ${note.by}`] : []), `created: ${note.created}`];
  return `---\n${head.join('\n')}\n---\n${note.body}\n`;
}

/**
 * Writes a note to its file.
 * @param root - The repo root.
 * @param note - The note.
 */
export function save(root: string, note: Note): void {
  const dir = join(root, NOTES_DIR, FOLDER[note.kind]);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${note.slug}.md`), serialize(note));
}

/**
 * Adds a new note.
 * @param root - The repo root.
 * @param input - The kind, title, path globs and body of the note.
 * @returns The new note, with a slug that no other note has.
 */
export function add(root: string, input: { kind: Kind; title: string; paths: string[]; body: string }): Note {
  const taken = new Set(list(root).map((n) => n.slug));
  const base = slugify(input.title);
  let slug = base;
  for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
  const note: Note = { slug, kind: input.kind, title: input.title, paths: input.paths.length ? input.paths : ['**'], status: 'active', created: new Date().toISOString().slice(0, 10), body: input.body.trim() };
  save(root, note);
  return note;
}

/**
 * Marks a note as retired.
 * @param root - The repo root.
 * @param slug - The slug of the note to retire.
 * @param by - The slug of the note that replaces it.
 * @returns The retired note.
 */
export function retire(root: string, slug: string, by?: string): Note {
  const note = list(root).find((n) => n.slug === slug);
  if (!note) throw new Error(`no note ${slug}`);
  const next: Note = { ...note, status: 'retired', ...(by ? { by } : {}) };
  save(root, next);
  return next;
}

/**
 * Selects the active notes for a set of files.
 * @param notes - All notes of the repo.
 * @param paths - The files of the task. With no files, all active notes apply.
 * @returns The active notes whose path globs match one of the files.
 */
export function select(notes: Note[], paths: string[]): Note[] {
  const hit = (n: Note) => paths.length === 0 || paths.some((p) => n.paths.some((g) => matchesGlob(p, g)));
  return notes.filter((n) => n.status === 'active' && hit(n));
}

/**
 * Formats notes as context lines for an agent.
 * @param notes - The notes to show.
 * @returns One line for each note.
 */
export function format(notes: Note[]): string[] {
  return notes.map((n) => `- ${n.kind} ${n.slug}: ${n.title}. ${n.body.replace(/\s+/g, ' ')}`);
}

/**
 * Splits MEMORY.md into decision notes, one for each level 2 heading.
 * @param root - The repo root.
 * @returns The new notes. MEMORY.md stays: delete it after review.
 */
export function migrate(root: string): Note[] {
  const file = join(root, 'MEMORY.md');
  if (!existsSync(file)) throw new Error('no MEMORY.md in the repo root');
  const sections = readFileSync(file, 'utf8').split(/^## /m).slice(1);
  init(root);
  return sections.map((s) => {
    const [title = 'note', ...rest] = s.split('\n');
    return add(root, { kind: 'decision', title: title.trim(), paths: ['**'], body: rest.join('\n').trim() });
  });
}
