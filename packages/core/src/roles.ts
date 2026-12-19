import { pluginRoles } from './plugin.ts';
import type { Profile } from './profile.ts';

export type Tier = 'small' | 'mid' | 'large';

export type Role = {
  id: string;
  does: string;
  write: string[];
  tier: Tier;
  commands: string[];
  allow?: string[];
  deny?: string[];
  lines: string[];
};

const UI_FILES = ['**/*.html', '**/*.css', '**/*.scss', '**/*.stories.ts'];
const UI_WRITE = ['**/*.ts', '**/*.tsx', '**/*.jsx', '**/*.html', '**/*.scss', '**/*.css', '**/*.swift'];

export const ROLES: Role[] = [
  { id: 'explorer', does: 'find code and answer where and how', write: [], tier: 'small', commands: [], lines: ['Answer with file:line facts only.'] },
  { id: 'reviewer', does: 'examine a diff for defects', write: [], tier: 'large', commands: [], lines: ['Report only defects that a check cannot find. Attach a file:line to each.', 'Write NONE when there is no defect.', 'For each defect, run: hk notes add "<cause> -> <fix>" --path <file> --type review.'] },
  { id: 'implementer', does: 'production code: features, logic and repairs', write: ['**'], deny: UI_FILES, tier: 'large', commands: ['lint', 'test', 'build'], lines: ['Change only what is necessary for the goal. Add or update the test of each change.', 'Write the TypeScript first: inputs, outputs, signals and logic. The designer role writes the templates and styles after you.', 'You can make the files of a new component with a generator. Do not change an existing template or style.'] },
  { id: 'ui', does: 'components, templates, pages, features', write: UI_WRITE, tier: 'large', commands: ['format', 'style', 'lint', 'test', 'build'], lines: ['Use only the libraries in the Libraries line and the uiLibraries of the profile.', 'Update the spec of each component you change.'] },
  { id: 'designer', does: 'templates, styles, stories and their format', write: UI_FILES, tier: 'mid', commands: ['format', 'style', 'lint', 'test', 'build'], lines: ['Use the inputs, outputs and signals of the implementer role. To change a .ts file, report BLOCKED to the implementer role.', 'Keep the format of the Prettier config and the rules of the Stylelint config. Do not change these configs.'] },
  { id: 'unit-tester', does: 'unit tests and test helpers', write: ['**/*.spec.*', '**/*.test.*', '**/test/**', '**/tests/**', '**/__tests__/**', '**/testing/**'], tier: 'mid', commands: ['test'], lines: ['Do not change production code. Report a bug you find as BLOCKED.'] },
  { id: 'e2e-tester', does: 'end-to-end specs', write: ['e2e/**', '**/e2e/**', '**/*-e2e/**', '**/*.e2e.ts', '**/*.e2e-spec.ts'], tier: 'mid', commands: ['e2e'], lines: ['Select elements by role and by the name that a screen reader gives.'] },
  { id: 'migrator', does: 'framework and dependency upgrades', write: ['**'], tier: 'large', commands: ['lint', 'test', 'build'], allow: ['package.json', '**/package.json', 'pnpm-lock.yaml', 'package-lock.json', 'pnpm-workspace.yaml', 'tsconfig*.json', '**/tsconfig*.json', 'migrations.json'], lines: ['Use the migration tool of the framework first. Then repair the remaining items by hand.'] },
  { id: 'docs', does: 'README and docs prose in STE', write: ['**/*.md'], tier: 'small', commands: [], lines: ['Write ASD-STE100 Simplified Technical English.', 'Keep each document short.'] },
  { id: 'merger', does: 'repair merge problems between tickets', write: ['**'], tier: 'large', commands: ['lint', 'test', 'build'], lines: ['Keep the intent of both sides. Do not drop a change.'] },
];

/** The values of a role that the profile can change. A role that is not known needs `does` and `write`. */
export type RoleOverride = Partial<Pick<Role, 'does' | 'write' | 'tier' | 'commands' | 'allow' | 'deny' | 'lines'>>;

type RoleSource = Partial<Pick<Profile, 'roles' | 'plugins' | 'root'>>;

/**
 * Gives all roles of a repo: the core roles, the roles of its plugins and the roles of the profile.
 * @param profile - The repo profile. Without it, only the core roles.
 * @returns The roles, with the values of the profile on top.
 */
export function roles(profile?: RoleSource): Role[] {
  const base = [...ROLES, ...pluginRoles(profile ?? {})];
  const overrides = profile?.roles ?? {};
  const known = base.map((r) => ({ ...r, ...overrides[r.id] }));
  const added = Object.entries(overrides)
    .filter(([id, o]) => !base.some((r) => r.id === id) && o.does && o.write)
    .map(([id, o]) => ({ id, does: o.does ?? '', write: o.write ?? [], tier: o.tier ?? 'mid', commands: o.commands ?? ['lint', 'test'], lines: o.lines ?? [], ...(o.allow ? { allow: o.allow } : {}), ...(o.deny ? { deny: o.deny } : {}) }));
  return [...known, ...added];
}

/**
 * Gives one role of a repo.
 * @param id - The role id.
 * @param profile - The repo profile: its root, its plugins and its `roles` value.
 * @returns The role.
 */
export function role(id: string, profile?: RoleSource): Role {
  const all = roles(profile);
  const r = all.find((x) => x.id === id);
  if (!r) throw new Error(`unknown role ${id}. Roles: ${all.map((x) => x.id).join(', ')}`);
  return r;
}
