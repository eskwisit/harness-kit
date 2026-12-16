import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { causeOf, fileOf, locate, NOTES_DIR, type Gotcha } from './gotcha.ts';
import { read, write } from './store.ts';

/** The file that links gate error signatures to gotchas, relative to the repo root. */
export const SIGNATURES_FILE = `${NOTES_DIR}/signatures.json`;

type Links = Record<string, { file: string; cause: string }>;

function readLinks(root: string): Links {
  const file = join(root, SIGNATURES_FILE);
  if (!existsSync(file)) return {};
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Links;
  } catch {
    return {};
  }
}

function writeLinks(root: string, links: Links): void {
  const sorted = Object.fromEntries(Object.entries(links).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  mkdirSync(dirname(join(root, SIGNATURES_FILE)), { recursive: true });
  writeFileSync(join(root, SIGNATURES_FILE), `${JSON.stringify(sorted, null, 2)}\n`);
}

/**
 * Links a gate error signature to a gotcha.
 * @param root - The repo root.
 * @param sig - The signature of the gate error.
 * @param gotcha - The gotcha that explains the error.
 */
export function link(root: string, sig: string, gotcha: Gotcha): void {
  writeLinks(root, { ...readLinks(root), [sig]: { file: fileOf(gotcha.scope, gotcha.type), cause: causeOf(gotcha.text) } });
}

/**
 * Finds the gotcha of a signature and adds 1 to its seen count. Links to gotchas that no longer exist go away.
 * @param root - The repo root.
 * @param sig - The signature of the gate error.
 * @returns The gotcha, or nothing when the signature is not known.
 */
export function recallGotcha(root: string, sig: string): Gotcha | undefined {
  const links = readLinks(root);
  const alive = Object.entries(links).filter(([, l]) => read(root, locate(l.file).scope, locate(l.file).type).some((g) => causeOf(g.text) === l.cause));
  if (alive.length !== Object.keys(links).length) writeLinks(root, Object.fromEntries(alive));
  const hit = links[sig];
  if (!hit || !alive.some(([s]) => s === sig)) return undefined;
  const { scope, type } = locate(hit.file);
  const all = read(root, scope, type);
  const found = all.find((g) => causeOf(g.text) === hit.cause);
  if (!found) return undefined;
  found.seen += 1;
  write(root, scope, type, all);
  return found;
}
