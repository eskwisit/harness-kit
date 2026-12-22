import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Profile } from './profile.ts';

/**
 * Gives the hk command of the repo for its package manager. A pnpm repo with its own `hk` script gets `node_modules/.bin/hk`, because that bin runs hk from source when the source exists. It skips the start of the pinned pnpm version (about 1.6 s) and keeps the exit codes, which `node --run` does not. Other pnpm repos get `pnpm exec hk`, because `pnpm <script>` checks the dependencies before each run.
 * @param profile - The repo profile.
 * @returns `node_modules/.bin/hk`, `pnpm exec hk` or `npx hk`.
 */
export const hkCommand = (profile: Pick<Profile, 'pm'> & { root?: string }): string => {
  if (profile.pm !== 'pnpm') return 'npx hk';
  return profile.root && hasHkScript(profile.root) ? 'node_modules/.bin/hk' : 'pnpm exec hk';
};

function hasHkScript(root: string): boolean {
  try {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { scripts?: Record<string, string> };
    return typeof pkg.scripts?.['hk'] === 'string';
  } catch {
    return false;
  }
}
