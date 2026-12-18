import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { dirEntries } from './path-age.ts';

const isEntry = (line: string): boolean => {
  if (!line) return false;
  try {
    JSON.parse(line);
    return true;
  } catch {
    return false;
  }
};

/**
 * Cuts a JSON lines log that readers read with line cursors. When the log has more than `max` lines, it keeps the last `keep` lines and lowers each cursor by the number of dropped entries.
 * It does not cut the log when a writer adds a line during the cut.
 * @param file - The log file.
 * @param cursors - The folder of the cursor files. Each file holds the index of the next entry for one reader.
 * @param max - The maximum number of lines.
 * @param keep - The number of lines to keep.
 * @returns The log file and the number of dropped lines, or nothing when it did not cut.
 */
export function capLog(file: string, cursors: string, max = 10000, keep = 5000): string[] {
  const text = readFileSync(file, 'utf8');
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  if (lines.length <= max) return [];
  const cut = lines.length - keep;
  const dropped = lines.slice(0, cut).filter(isEntry).length;
  const tmp = `${file}.sweep`;
  writeFileSync(tmp, `${lines.slice(cut).join('\n')}\n`);
  if (statSync(file).size !== Buffer.byteLength(text)) {
    rmSync(tmp, { force: true });
    return [];
  }
  renameSync(tmp, file);
  const cursorTmp = join(dirname(cursors), '.sweep-cursor');
  for (const name of dirEntries(cursors)) {
    const path = join(cursors, name);
    const n = Number(readFileSync(path, 'utf8'));
    if (!Number.isFinite(n)) continue;
    writeFileSync(cursorTmp, String(Math.max(0, n - dropped)));
    renameSync(cursorTmp, path);
  }
  return [`${file} (${cut} lines)`];
}

/**
 * Moves a big log to `<file>.1`. It replaces the old `<file>.1`. A process that still writes the log writes to `<file>.1`.
 * @param file - The log file.
 * @param maxBytes - The maximum size.
 * @returns The log file, or nothing when the log is small or missing.
 */
export function rotateLog(file: string, maxBytes = 1024 * 1024): string[] {
  if (!existsSync(file) || statSync(file).size <= maxBytes) return [];
  renameSync(file, `${file}.1`);
  return [file];
}
