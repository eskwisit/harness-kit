import { commitlintRules } from './commitlint-rules.ts';
import type { Profile } from './profile.ts';

/** The commit types of a repo whose commitlint config does not set them. */
export const COMMIT_TYPES = ['build', 'chore', 'ci', 'docs', 'feat', 'fix', 'perf', 'refactor', 'revert', 'style', 'test'];

/**
 * Makes the commit settings of a profile. The types, scopes and header limit are read from commitlint at their first use, so a copy of the settings reads them.
 * @param root - The repo root.
 * @param own - The commit settings of harness.json. They replace the found values.
 * @returns The commit settings.
 */
export function lazyCommit(root: string, own: Partial<Profile['commit']> = {}): Profile['commit'] {
  const found: Profile['commit'] = {
    get types() {
      return commitlintRules(root).types ?? COMMIT_TYPES;
    },
    get scopes() {
      return commitlintRules(root).scopes ?? [];
    },
    sign: true,
    get headerMax() {
      return commitlintRules(root).headerMax || undefined;
    },
  };
  return Object.defineProperties(found, Object.getOwnPropertyDescriptors(own));
}
