import { existsSync, globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const section = (changelog: string, version: string): string => {
  const lines = changelog.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${version} `) || l === `## ${version}`);
  if (start < 0) return '';
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n').trim();
};

/**
 * Makes the body of one GitHub release from the nx changelog of each released package.
 * @param root - The workspace root.
 * @param ids - The released packages as `<name>@<version>`.
 * @returns The release body in Markdown: a table of the packages, then the changelog section of each package.
 */
export function releaseNotes(root: string, ids: string[]): string {
  const dirs = new Map(
    globSync('packages/*/package.json', { cwd: root }).map((f) => [(JSON.parse(readFileSync(join(root, f), 'utf8')) as { name: string }).name, join(root, f, '..')]),
  );
  const released = ids.map((id) => ({ name: id.slice(0, id.lastIndexOf('@')), version: id.slice(id.lastIndexOf('@') + 1) }));
  const table = ['| Package | Version |', '| --- | --- |', ...released.map((p) => `| [${p.name}](https://www.npmjs.com/package/${p.name}/v/${p.version}) | ${p.version} |`)];
  const sections = released.map((p) => {
    const file = join(dirs.get(p.name) ?? '', 'CHANGELOG.md');
    const body = existsSync(file) ? section(readFileSync(file, 'utf8'), p.version) : '';
    return `## ${p.name} ${p.version}\n\n${body || 'No changelog entry.'}`;
  });
  return [...table, '', ...sections].join('\n').concat('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(releaseNotes(process.cwd(), process.argv.slice(2)));
}
