import type { Profile } from './profile.ts';
import type { Role, Tier } from './roles.ts';

/** The thinking levels, from none to the most. */
export const EFFORTS = ['off', 'low', 'medium', 'high', 'xhigh', 'max'] as const;

/** One thinking level. */
export type Effort = (typeof EFFORTS)[number];

/** The thinking setting of the profile: a maximum level and a level for each role or tier. */
export type Thinking = { max?: Effort; roles?: Record<string, Effort> };

const BY_TIER: Record<Tier, Effort> = { small: 'low', mid: 'medium', large: 'high' };

/**
 * Gives the thinking level of a role. The tier gives the default level. The profile can set a level for a role id or a tier, and a maximum.
 * @param role - The role.
 * @param profile - The repo profile, with its `thinking` value.
 * @returns The thinking level, never above `thinking.max`.
 */
export function effortFor(role: Pick<Role, 'id' | 'tier'>, profile?: Partial<Pick<Profile, 'thinking'>>): Effort {
  const t = profile?.thinking ?? {};
  const want = t.roles?.[role.id] ?? t.roles?.[role.tier] ?? BY_TIER[role.tier];
  const max = t.max ?? 'max';
  return EFFORTS.indexOf(want) > EFFORTS.indexOf(max) ? max : want;
}
