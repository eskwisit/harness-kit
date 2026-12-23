import { EFFORTS, type Effort, type Pins, type Tier } from '@eskwisit/core';
import { modelFacts } from './catalog.ts';
import { desktopModels, withDesktopModels, type DesktopModel } from './desktop-catalog.ts';
import { candidates } from './models.ts';

const TIERS: Tier[] = ['small', 'mid', 'large'];

/**
 * Gives the highest thinking level that each model accepts.
 * @param models - The models, with their thinking levels.
 * @returns The level, or undefined when a model gives no level.
 */
export function sharedMax(models: Pick<DesktopModel, 'levels'>[]): Effort | undefined {
  const tops = models.map((m) => Math.max(-1, ...m.levels.map((l) => EFFORTS.indexOf(l))));
  if (!tops.length || tops.some((t) => t < 0)) return undefined;
  return EFFORTS[Math.min(...tops)];
}

/**
 * Finds the models of each tier from the models that the agent can really use, and the highest thinking level of these models.
 * Only PI-Desktop tells hk which models a subagent can use. Without such models, hk finds nothing and each agent uses its own model.
 * @param usable - The models that the agent can use. By default, the models that PI-Desktop gives to subagents.
 * @param facts - The price and the release date of each known model, by `provider/id`.
 * @returns The models of each tier that has models, best first, and the thinking maximum.
 */
export function discoverPins(usable: DesktopModel[] = desktopModels(), facts: ReturnType<typeof modelFacts> = modelFacts()): Pins {
  if (!usable.length) return {};
  const all = withDesktopModels(usable, facts);
  const models = Object.fromEntries(TIERS.map((tier): [Tier, string[]] => [tier, candidates('pi-desktop', { id: tier, tier }, {}, all)]).filter(([, list]) => list.length));
  const max = sharedMax(usable);
  return { ...(Object.keys(models).length ? { models } : {}), ...(max ? { thinking: { max } } : {}) };
}
