import type { Profile } from './profile.ts';

export type Tier = 'small' | 'mid' | 'large';

export type Role = {
  id: string;
  does: string;
  write: string[];
  tier: Tier;
  commands: string[];
  allow?: string[];
  lines: string[];
};

const VIEW = ['**/*.ts', '**/*.html', '**/*.scss'];
const STATE = ['**/*-store.ts', '**/*-store.spec.ts', '**/with-*.ts', '**/with-*.spec.ts', '**/data-store/**'];
const DATA = ['**/*-api.ts', '**/*-api.spec.ts', '**/*-model.ts', '**/data-access/**', '**/data-vendors/**'];

export const ROLES: Role[] = [
  { id: 'explorer', does: 'find code and answer where and how', write: [], tier: 'small', commands: [], lines: ['Answer with file:line facts only.'] },
  { id: 'reviewer', does: 'review a diff for defects', write: [], tier: 'large', commands: [], lines: ['Report only defects that a check cannot find. Tie each to file:line.', 'Write NONE when there is no defect.'] },
  { id: 'angular-ui', does: 'components, templates, pages, features', write: VIEW, tier: 'mid', commands: ['lint', 'test', 'build'], lines: ['Use only design system components from the profile.', 'Update the spec of each component you change.'] },
  { id: 'a11y', does: 'WAI-ARIA, keyboard, focus, contrast fixes', write: VIEW, tier: 'mid', commands: ['lint', 'test'], lines: ['Follow WAI-ARIA Authoring Practices.', 'Do not change behavior or layout beyond the fix.'] },
  { id: 'state', does: 'signal stores, store features, rxjs flows', write: STATE, tier: 'mid', commands: ['lint', 'test'], lines: ['Update or add the store spec.'] },
  { id: 'data-access', does: 'API classes, DTOs, mappers', write: DATA, tier: 'mid', commands: ['lint', 'test'], lines: ['Assert the exact request in the spec.'] },
  { id: 'charts', does: 'chart components and chart data', write: ['**/charts/**', '**/*chart*'], tier: 'mid', commands: ['lint', 'test'], lines: ['Give each chart a text alternative.'] },
  { id: 'util', does: 'pure functions, types and constants', write: ['**/*.ts'], tier: 'small', commands: ['lint', 'test'], lines: ['Write pure functions with no Angular dependency.', 'Add or update the spec.'] },
  { id: 'styles', does: 'SCSS, tokens, Tailwind classes', write: ['**/*.scss', '**/*.css', '**/*.html'], tier: 'small', commands: ['lint', 'stylelint'], lines: ['Use tokens. Do not write raw colors or fonts.'] },
  { id: 'unit-tester', does: 'unit specs and test helpers', write: ['**/*.spec.ts', 'testing/**'], tier: 'mid', commands: ['test'], lines: ['Do not change production code. Report a bug you find as BLOCKED.'] },
  { id: 'e2e-tester', does: 'end-to-end specs', write: ['e2e/**', '**/e2e/**', '**/*-e2e/**', '**/*.e2e.ts', '**/*.e2e-spec.ts'], tier: 'mid', commands: ['e2e'], lines: ['Select elements by role and accessible name.'] },
  { id: 'migrator', does: 'framework and dependency upgrades', write: ['**'], tier: 'large', commands: ['lint', 'test', 'build'], allow: ['package.json', '**/package.json', 'pnpm-lock.yaml', 'package-lock.json', 'pnpm-workspace.yaml', 'tsconfig*.json', '**/tsconfig*.json', 'migrations.json'], lines: ['Use nx migrate or ng update first. Fix the rest by hand.'] },
  { id: 'docs', does: 'README and docs prose in STE', write: ['**/*.md'], tier: 'small', commands: [], lines: ['Write ASD-STE100 Simplified Technical English.', 'Keep each document short.'] },
  { id: 'merger', does: 'resolve merge conflicts between tickets', write: ['**'], tier: 'mid', commands: ['lint', 'test', 'build'], lines: ['Keep the intent of both sides. Do not drop a change.'] },
];

/** The values of a role that the profile can change. */
export type RoleOverride = Partial<Pick<Role, 'write' | 'tier' | 'commands' | 'allow' | 'lines'>>;

/**
 * Gives a role, with the values of the profile on top.
 * @param id - The role id.
 * @param profile - The repo profile. Its `roles` value changes the paths, the tier, the commands or the lines of a role.
 * @returns The role.
 */
export function role(id: string, profile?: Pick<Profile, 'roles'>): Role {
  const r = ROLES.find((x) => x.id === id);
  if (!r) throw new Error(`unknown role ${id}. Roles: ${ROLES.map((x) => x.id).join(', ')}`);
  return { ...r, ...profile?.roles?.[id] };
}
