import { execFileSync } from 'node:child_process';
import type { Commit, Release, Released } from './changelog.ts';

const TAG = /^(?<name>@[^@/]+\/[^@]+)@(?<version>\d+\.\d+\.\d+.*)$/;

/**
 * Reads all releases of the repo from the package tags and the git history.
 * @param root - The repo root.
 * @param next - The release that has no tags yet. It contains the commits after the last tag up to HEAD.
 * @returns The releases, oldest first. A release holds the commits that change files in `packages/`.
 */
export function readReleases(root: string, next?: { day: string; packages: Released[] }): Release[] {
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();
  const order = git('rev-list', '--reverse', 'HEAD').split('\n');
  const bySha = new Map<string, Released[]>();
  for (const tag of git('tag', '--list', '@*').split('\n').filter(Boolean)) {
    const g = TAG.exec(tag)?.groups;
    const sha = g && git('rev-list', '-n', '1', tag);
    if (g?.['name'] && g['version'] && sha && order.includes(sha)) bySha.set(sha, [...(bySha.get(sha) ?? []), { name: g['name'], version: g['version'] }]);
  }
  const points = [...bySha.keys()].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const commits = (from: string | undefined, to: string): Commit[] =>
    git('log', '--format=%H%x1f%s%x1f%b%x1e', from ? `${from}..${to}` : to, '--', 'packages')
      .split('\x1e')
      .map((r) => r.trim())
      .filter(Boolean)
      .map((r) => {
        const [sha = '', subject = '', body = ''] = r.split('\x1f');
        return { sha, subject, body };
      });
  const releases: Release[] = points.map((sha, i) => ({ day: git('show', '-s', '--format=%cs', sha), packages: bySha.get(sha) ?? [], commits: commits(points[i - 1], sha) }));
  if (next) releases.push({ ...next, commits: commits(points.at(-1), 'HEAD') });
  return releases;
}
