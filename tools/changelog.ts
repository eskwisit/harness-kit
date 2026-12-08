/** One released package. */
export type Released = { name: string; version: string };

const HEADER = '# Changelog';
const SKIP = /Updated Dependencies/;

/**
 * Merges the changelog entries of several packages into one list for each heading.
 * A change that is in more than one package shows one time only.
 * @param entries - The nx changelog entry of each package, with its `## <version>` line.
 * @returns The headings and their changes, in the first order found, without the dependency updates.
 */
export function mergeEntries(entries: string[]): string {
  const groups = new Map<string, Set<string>>();
  for (const entry of entries) {
    let heading = '';
    for (const line of entry.split('\n')) {
      if (line.startsWith('### ')) heading = line;
      else if (heading && !SKIP.test(heading) && line.startsWith('- ')) groups.set(heading, (groups.get(heading) ?? new Set()).add(line));
    }
  }
  return [...groups].map(([heading, lines]) => `${heading}\n\n${[...lines].join('\n')}`).join('\n\n');
}

/**
 * Makes the entry of one release for the root changelog.
 * @param day - The release day, as YYYY-MM-DD.
 * @param released - The released packages.
 * @param entries - The nx changelog entry of each released package.
 * @returns The entry: the day, a table of the packages, then the merged changes.
 */
export function rootEntry(day: string, released: Released[], entries: string[]): string {
  const table = ['| Package | Version |', '| --- | --- |', ...released.map((p) => `| [${p.name}](https://www.npmjs.com/package/${p.name}/v/${p.version}) | ${p.version} |`)];
  const changes = mergeEntries(entries) || 'Only the versions of the dependencies changed.';
  return `## ${day}\n\n${table.join('\n')}\n\n${changes}\n`;
}

/**
 * Puts a new entry at the top of a changelog.
 * @param changelog - The current changelog text, or an empty text.
 * @param entry - The new entry.
 * @returns The changelog with the header, the new entry, then the old entries.
 */
export function prependEntry(changelog: string, entry: string): string {
  const old = changelog.replace(HEADER, '').trim();
  return `${HEADER}\n\n${entry.trim()}\n${old ? `\n${old}\n` : ''}`;
}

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
