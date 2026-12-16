import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { NOTES_DIR, type Gotcha } from './gotcha.ts';
import { add } from './notes.ts';

const OLD = ['gotchas', 'decisions'];

function target(glob: string): { path: string; type?: string; folder?: boolean } {
  const parts = glob.split('/');
  const stop = parts.findIndex((p) => /[*?[{]/.test(p));
  if (stop < 0) return { path: glob };
  const last = parts[parts.length - 1] ?? '';
  const type = /\.(spec|test)\.\w+$/.test(last) ? 'spec' : /\*\.(\w+)$/.exec(last)?.[1];
  return { path: parts.slice(0, stop).join('/'), folder: true, ...(type ? { type } : {}) };
}

function oneLine(title: string, body: string): string {
  const text = `${title}: ${body}`.replace(/\s+/g, ' ').trim();
  return text.includes('->') ? text : `${title} -> ${body.replace(/\s+/g, ' ').trim()}`;
}

/**
 * Moves the notes of the old format, one file for each note in `gotchas/` and `decisions/`, into the gotcha tree.
 * A decision becomes a gotcha: the trap is to break the decision. Retired notes go away. The old files are deleted.
 * @param root - The repo root.
 * @returns The new gotchas.
 */
export function migrateOld(root: string): Gotcha[] {
  const made: Gotcha[] = [];
  for (const folder of OLD) {
    const dir = join(root, NOTES_DIR, folder);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.md'))) {
      const text = readFileSync(join(dir, f), 'utf8');
      const head = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
      const fields = Object.fromEntries((head?.[1] ?? '').split('\n').map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
      if (fields['status'] === 'retired') continue;
      const globs = fields['paths'] ? (JSON.parse(fields['paths']) as string[]) : ['**'];
      for (const g of globs) made.push(add(root, { text: oneLine(fields['title'] ?? f, (head?.[2] ?? text).trim()), ...target(g) }).gotcha);
    }
    rmSync(dir, { recursive: true, force: true });
  }
  return made;
}

/**
 * Moves the sections of MEMORY.md into the gotchas of the repo root, one for each level 2 heading.
 * @param root - The repo root.
 * @returns The new gotchas. MEMORY.md stays: delete it after review.
 */
export function migrateMemory(root: string): Gotcha[] {
  const file = join(root, 'MEMORY.md');
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .split(/^## /m)
    .slice(1)
    .map((s) => {
      const [title = 'note', ...rest] = s.split('\n');
      return add(root, { text: oneLine(title.trim(), rest.join(' ').trim()), path: '.' }).gotcha;
    });
}
