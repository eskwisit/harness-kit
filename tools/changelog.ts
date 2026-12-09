/** One released package. */
export type Released = { name: string; version: string };

/** One commit of the history. */
export type Commit = { sha: string; subject: string; body: string };

/** One release: the day, the released packages and the commits since the release before it. */
export type Release = { day: string; packages: Released[]; commits: Commit[] };

const HEADER = '# Changelog';
const REPO = 'https://github.com/eskwisit/harness-kit';
const SUBJECT = /^(?<type>[a-z]+)(?:\((?<scope>[^)]+)\))?(?<bang>!)?: (?<summary>.+)$/;
const TITLES: Record<string, string> = { feat: '🚀 Features', fix: '🩹 Fixes', perf: '🔥 Performance', refactor: '💅 Refactors', revert: '⏪ Revert' };
const BREAKING = '⚠️  Breaking Changes';

type Change = { type: string; scope?: string; summary: string; breaking: boolean; sha: string };

function parse(c: Commit): Change | null {
  const g = SUBJECT.exec(c.subject)?.groups;
  if (!g?.['type'] || !g['summary'] || !TITLES[g['type']]) return null;
  return { type: g['type'], scope: g['scope'], summary: g['summary'], breaking: !!g['bang'] || /^BREAKING[ -]CHANGE:/m.test(c.body), sha: c.sha.slice(0, 7) };
}

function line(c: Change, mark: boolean): string {
  const scope = c.scope ? `**${c.scope}:** ` : '';
  return `- ${mark && c.breaking ? '⚠️  ' : ''}${scope}${c.summary} ([${c.sha}](${REPO}/commit/${c.sha}))`;
}

/**
 * Makes the change lists of one release, with one heading for each commit type.
 * @param commits - The commits of the release, newest first.
 * @returns The headings and their changes, or an empty text when no commit has a visible type.
 */
export function changes(commits: Commit[]): string {
  const list = commits.map(parse).filter((c): c is Change => c !== null);
  const groups = Object.keys(TITLES).map((t) => [TITLES[t], list.filter((c) => c.type === t).map((c) => line(c, true))] as const);
  const breaking = list.filter((c) => c.breaking).map((c) => line(c, false));
  return [...groups, [BREAKING, breaking] as const]
    .filter(([, lines]) => lines.length)
    .map(([title, lines]) => `### ${title}\n\n${lines.join('\n')}`)
    .join('\n\n');
}

/**
 * Makes the entry of one release.
 * @param release - The release.
 * @returns The entry: the version when all packages have one version, the day, a table of the packages, then the changes.
 */
export function releaseEntry(release: Release): string {
  const packages = [...release.packages].sort((a, b) => a.name.localeCompare(b.name));
  const table = ['| Package | Version |', '| --- | --- |', ...packages.map((p) => `| [${p.name}](https://www.npmjs.com/package/${p.name}/v/${p.version}) | ${p.version} |`)];
  const one = new Set(packages.map((p) => p.version)).size === 1 && packages.length > 1 ? `v${packages[0]?.version} ` : '';
  return `## ${one}${one ? `(${release.day})` : release.day}\n\n${table.join('\n')}\n\n${changes(release.commits) || 'Only the versions of the packages changed.'}\n`;
}

/**
 * Makes the full changelog. The result replaces the old file fully.
 * @param releases - All releases, oldest first.
 * @returns The changelog text, newest release first.
 */
export function renderChangelog(releases: Release[]): string {
  return `${HEADER}\n\n${[...releases].reverse().map(releaseEntry).join('\n')}`;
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
