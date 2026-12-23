import type { Role, Tier } from '@eskwisit/core';
import { catalog, piProvider, type Model } from './catalog.ts';
import { desktopCatalog } from './desktop-catalog.ts';
import type { Host } from './host.ts';

/** The highest number of models for one role: the first model, then its fallback models. */
export const MAX_CANDIDATES = 4;

const TIERS: Tier[] = ['small', 'mid', 'large'];
const SNAPSHOT = /(preview|latest|customtools|computer-use|research|robotics|-\d{8}$)/;
const CLAUDE_PROVIDER = 'anthropic';

const key = (m: Model) => `${m.provider}/${m.id}`;
const version = (id: string) => (id.match(/\d+/g) ?? []).map(Number);

function byVersion(a: string, b: string): number {
  const [x, y] = [version(a), version(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? -1) !== (y[i] ?? -1)) return (y[i] ?? -1) - (x[i] ?? -1);
  return 0;
}

const newest = (a: Model, b: Model) => (b.released ?? '').localeCompare(a.released ?? '') || byVersion(a.id, b.id);
const largest = (a: Model, b: Model) => (b.price ?? 0) - (a.price ?? 0) || newest(a, b);

/**
 * Gives the tier of each priced model. The prices of the user's models make three bands of equal size: the cheapest band is small, the most expensive band is large.
 * @param models - The models of the user.
 * @returns The tier, by `provider/id`. A model without a price, or a snapshot, has no tier.
 */
export function tiers(models: Model[]): Map<string, Tier> {
  const priced = models.filter((m) => m.price !== undefined && !SNAPSHOT.test(m.id));
  const prices = [...new Set(priced.map((m) => m.price!))].sort((a, b) => a - b);
  return new Map(priced.map((m) => [key(m), TIERS[Math.min(2, Math.floor((prices.indexOf(m.price!) * 3) / prices.length))]!]));
}

function alternate(models: Model[], provider?: string): Model[] {
  const groups = new Map<string, Model[]>();
  for (const m of [...models].sort(largest)) groups.set(m.provider, [...(groups.get(m.provider) ?? []), m]);
  const order = [...groups.keys()].sort((a, b) => Number(b === provider) - Number(a === provider));
  const out: Model[] = [];
  for (let i = 0; out.length < models.length; i++) for (const p of order) if (groups.get(p)![i]) out.push(groups.get(p)![i]!);
  return out;
}

/**
 * Finds the models of one value of the profile: an exact `provider/id`, an exact id, or a part of an id between dashes.
 * @param models - The models of the user.
 * @param want - The value of the profile.
 * @returns The matching models, newest first.
 */
export function matches(models: Model[], want: string): Model[] {
  const exact = models.filter((m) => key(m) === want || m.id === want);
  if (exact.length) return exact;
  return models.filter((m) => `-${m.id}-`.includes(`-${want}-`) && !SNAPSHOT.test(m.id)).sort(newest);
}

/**
 * Gives the models of a role, best first. The models of the profile come first. Then the models of the role's tier follow, the most expensive first and then the newest first, one provider after the other, so that a fallback model is on a different provider when possible.
 * @param host - The agent CLI, or `pi-desktop` for a PI-Desktop subagent file. Claude can use only the models of its own provider.
 * @param role - The role.
 * @param override - The `models` value of the profile: a model or a list of models for a role id or a tier.
 * @param models - The models of the user. By default, the catalog of this computer, with the models of the PI-Desktop providers for `pi-desktop`.
 * @param provider - The provider to use first. By default, the default provider of pi.
 * @returns The `provider/id` of each model, at most {@link MAX_CANDIDATES}. A `provider/id` of the profile stays when the catalog does not have it, but not for `pi-desktop`: PI-Desktop gets only the models that it gives. An empty list lets the agent CLI use its own default model.
 */
export function candidates(host: Host | 'pi-desktop', role: Pick<Role, 'id' | 'tier'>, override: Record<string, string | string[]> = {}, models: Model[] = host === 'pi-desktop' ? desktopCatalog() : catalog(), provider = piProvider()): string[] {
  const usable = host === 'claude' ? models.filter((m) => m.provider === CLAUDE_PROVIDER) : models;
  const wanted = [override[role.id] ?? [], override[role.tier] ?? []].flat();
  const tier = tiers(usable);
  const own = usable.filter((m) => tier.get(key(m)) === role.tier);
  const chosen = wanted.flatMap((w) => matches(usable, w).slice(0, 1).map(key).concat(w.includes('/') && host !== 'pi-desktop' ? [w] : []).slice(0, 1));
  const list = [...chosen, ...alternate(own, host === 'claude' ? CLAUDE_PROVIDER : provider).map(key)];
  return [...new Set(list)].slice(0, MAX_CANDIDATES);
}

/**
 * Gives the model argument of the agent CLI for one candidate.
 * @param host - The agent CLI.
 * @param candidate - The `provider/id` of the model.
 * @returns The id for Claude, the `provider/id` for pi.
 */
export function cliModel(host: Host, candidate: string): string {
  return host === 'claude' ? candidate.slice(candidate.indexOf('/') + 1) : candidate;
}
