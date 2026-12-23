import type { Profile } from './profile.ts';
import type { Role, Tier } from './roles.ts';

/** The thinking levels, from none to the most. */
export const EFFORTS = ['off', 'low', 'medium', 'high', 'xhigh', 'max'] as const;

/** One thinking level. */
export type Effort = (typeof EFFORTS)[number];

/** The thinking setting of the profile: a maximum level, a level for each role or tier, and a higher level for each retry. */
export type Thinking = { max?: Effort; roles?: Record<string, Effort>; retry?: boolean };

/** The thinking setting that hk uses when harness.json does not set it: no maximum. The tier of the role gives the level. */
export const DEFAULT_THINKING: Thinking = {};

const BY_TIER: Record<Tier, Effort> = { small: 'low', mid: 'medium', large: 'high' };

/**
 * Gives the thinking level of a role. The tier gives the default level. The profile can set a level for a role id or a tier, and a maximum.
 * With `thinking.retry`, each retry adds one level.
 * @param role - The role.
 * @param profile - The repo profile, with its `thinking` value.
 * @param attempt - The attempt number, from 0.
 * @returns The thinking level, never above `thinking.max`.
 */
export function effortFor(role: Pick<Role, 'id' | 'tier'>, profile?: Partial<Pick<Profile, 'thinking'>>, attempt = 0): Effort {
  const t = profile?.thinking ?? {};
  const want = EFFORTS.indexOf(t.roles?.[role.id] ?? t.roles?.[role.tier] ?? BY_TIER[role.tier]) + (t.retry ? attempt : 0);
  return EFFORTS[Math.min(want, EFFORTS.indexOf(t.max ?? 'max'))]!;
}
