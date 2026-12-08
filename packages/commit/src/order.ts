import { matchesGlob } from 'node:path';

/** The default sequence of the commit groups: dependencies first, the files of the workspace root last. */
export const DEFAULT_ORDER = ['deps', '*', 'tools', 'workspace'];

function rank(scope: string, order: string[]): number {
  const exact = order.indexOf(scope);
  if (exact >= 0) return exact;
  const glob = order.findIndex((g) => g !== '*' && matchesGlob(scope, g));
  if (glob >= 0) return glob;
  const rest = order.indexOf('*');
  return rest >= 0 ? rest : order.length;
}

/**
 * Sorts commit groups by the `commit.order` value of the profile.
 * @param groups - The groups, each with a scope.
 * @param order - Scope names or globs, in the sequence to commit. `*` is the position of the other scopes.
 * @returns The groups in commit sequence. Groups with the same rank stay in alphabetical sequence.
 */
export function sortGroups<T extends { scope: string }>(groups: T[], order: string[] = DEFAULT_ORDER): T[] {
  return [...groups].sort((a, b) => rank(a.scope, order) - rank(b.scope, order) || a.scope.localeCompare(b.scope));
}

/**
 * Makes the help line of `hk commit plan`.
 * @param groups - The sorted groups.
 * @returns The line that gives the commit sequence.
 */
export function orderHint(groups: { scope: string }[]): string {
  const list = groups.map((g) => g.scope).join(', ');
  return `Commit the groups in this sequence${list ? `: ${list}` : ''}. Commit a library before the code that uses it. Add ! after the scope for a change that breaks a published API. Set "commit": { "order": [...] } in harness.json to change the sequence.`;
}
