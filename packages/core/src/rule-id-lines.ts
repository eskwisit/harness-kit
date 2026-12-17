import { CORE } from './rules.ts';
import { languageRules } from './languages.ts';
import { pluginRules } from './plugin.ts';
import type { Profile } from './profile.ts';

/**
 * Lists the ids and texts of the rules of a repo.
 * @param profile - The profile of the repo.
 * @returns One line `<id>  <text>` for each rule.
 */
export function ruleIdLines(profile: Profile): string[] {
  return [...CORE, ...languageRules(profile), ...pluginRules(profile)].map((r) => `${r.id}  ${r.text}`);
}
