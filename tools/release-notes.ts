import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { firstEntry } from './changelog.ts';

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
