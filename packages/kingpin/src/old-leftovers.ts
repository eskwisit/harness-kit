import { join } from 'node:path';
import { dirEntries, pathAge } from './path-age.ts';

const DAY = 24 * 3600 * 1000;

/** Age in days after which a `<folder>.kept-<time>` folder of hk goes. */
export const KEPT_DAYS = 14;

/**
 * Finds the leftover folders of hk in the temporary folder: `hk-bench-*` folders of the benchmark and the tests, which hold no user work, and `*.kept-<time>` folders that hk moved aside.
 * @param tmp The temporary folder.
 * @param now The time now, in milliseconds.
 * @param age The age in milliseconds after which a bench folder goes.
 * @returns The paths of the old folders.
 */
export function oldLeftovers(tmp: string, now: number, age: number): string[] {
  const bench = dirEntries(tmp)
    .filter((f) => f.startsWith('hk-bench-'))
    .map((f) => join(tmp, f))
    .filter((path) => (pathAge(path, now) ?? 0) > age);
  const trees = join(tmp, 'hk-worktrees');
  const kept = dirEntries(trees).flatMap((repo) =>
    dirEntries(join(trees, repo))
      .filter((f) => /\.kept-\d+$/.test(f))
      .map((f) => join(trees, repo, f))
      .filter((path) => (pathAge(path, now) ?? 0) > KEPT_DAYS * DAY),
  );
  return [...bench, ...kept];
}
