import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Gives the newest entry of the root changelog.
 * @param changelog - The root changelog text.
 * @returns The body of the first `## ` entry, without its heading.
 */
export function firstEntry(changelog: string): string {
  const lines = changelog.split('\n');
  const start = lines.findIndex((l) => l.startsWith('## '));
  if (start < 0) return '';
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n').trim();
}

/**
 * Makes the body of one GitHub release from the newest entry of the root changelog.
 * @param root - The workspace root.
 * @returns The release body in Markdown.
 */
export function releaseNotes(root: string): string {
  return `${firstEntry(readFileSync(join(root, 'CHANGELOG.md'), 'utf8'))}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(releaseNotes(process.cwd()));
}
