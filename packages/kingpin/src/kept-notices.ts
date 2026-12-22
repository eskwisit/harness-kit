import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { hkDir } from './store.ts';

const KEPT = /^hk (?:kept|keeps) (.+?): it /;
const MAX_SEEN = 500;

const seenFile = (root: string): string => join(hkDir(root), 'kept-seen.json');

function readSeen(root: string): string[] {
  try {
    const seen: unknown = JSON.parse(readFileSync(seenFile(root), 'utf8'));
    return Array.isArray(seen) ? seen.filter((s): s is string => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

function writeSeen(root: string, seen: string[]): void {
  try {
    mkdirSync(dirname(seenFile(root)), { recursive: true });
    writeFileSync(seenFile(root), JSON.stringify(seen.slice(-MAX_SEEN)));
  } catch {
    return;
  }
}

/**
 * Cuts the repeat of the kept-folder warnings. A folder gets its full warning the first time only, and hk saves the folder in `.git/hk/kept-seen.json`.
 * The folders that hk warned about before give one summary line for all of them. A line that is not a kept-folder warning stays.
 * @param root The main checkout.
 * @param lines The warning lines.
 * @returns The new warnings, and one summary line when some folders were already known.
 */
export function keptNotices(root: string, lines: string[]): string[] {
  const known = existsSync(seenFile(root)) ? readSeen(root) : [];
  const fresh: string[] = [];
  const out: string[] = [];
  const repeats: string[] = [];
  for (const line of lines) {
    const dir = KEPT.exec(line)?.[1];
    if (!dir) out.push(line);
    else if (known.includes(dir)) repeats.push(dir);
    else {
      fresh.push(dir);
      out.push(line);
    }
  }
  if (fresh.length) writeSeen(root, [...known, ...fresh]);
  if (repeats.length) out.push(`hk kept ${repeats.length} ${repeats.length === 1 ? 'folder' : 'folders'} with work that did not land: ${dirname(repeats[0]!)}`);
  return out;
}
