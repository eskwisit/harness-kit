import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Profile } from './profile.ts';

/**
 * Gives the hk command of the repo for its package manager. A pnpm repo with its own `hk` script keeps `pnpm hk`, because that script can run hk from source. Other pnpm repos get `pnpm exec hk`, because `pnpm <script>` checks the dependencies before each run.
 * @param profile - The repo profile.
 * @returns `pnpm hk`, `pnpm exec hk` or `npx hk`.
 */
export const hkCommand = (profile: Pick<Profile, 'pm'> & { root?: string }): string => {
  if (profile.pm !== 'pnpm') return 'npx hk';
  return profile.root && hasHkScript(profile.root) ? 'pnpm hk' : 'pnpm exec hk';
};

function hasHkScript(root: string): boolean {
  try {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { scripts?: Record<string, string> };
    return typeof pkg.scripts?.['hk'] === 'string';
  } catch {
    return false;
  }
}
