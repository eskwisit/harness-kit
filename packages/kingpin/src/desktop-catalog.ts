import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { Effort } from '@eskwisit/core';
import { modelFacts, type Model } from './catalog.ts';

/** One model that PI-Desktop lets a subagent use, with the thinking levels that PI-Desktop gives for it. */
export type DesktopModel = { provider: string; id: string; levels: Effort[] };

const desktopDb = () => process.env['HK_PI_DESKTOP_DB'] ?? join(homedir(), '.pi-desktop', 'pi.sqlite');

const QUERY = [
  "select distinct p.vendor_key as provider, json_extract(m.value, '$.id') as id, json_extract(m.value, '$.thinkingLevels') as levels",
  "from providers p, json_each(p.config_json, '$.models') m",
  "where p.enabled = 1 and json_extract(m.value, '$.availableForSubagents') = 1",
].join(' ');

type Row = { provider?: unknown; id?: unknown; levels?: unknown };

const levelsOf = (value: unknown): Effort[] => {
  try {
    const list: unknown = typeof value === 'string' ? JSON.parse(value) : [];
    return Array.isArray(list) ? list.filter((l): l is Effort => typeof l === 'string') : [];
  } catch {
    return [];
  }
};

/**
 * Reads the models that PI-Desktop lets a subagent use: the models of an enabled provider that have `availableForSubagents`.
 * @param db - The database file of PI-Desktop.
 * @returns The models with the vendor key of their provider, for example `anthropic`. An empty list when PI-Desktop or sqlite3 is not installed.
 */
export function desktopModels(db: string = desktopDb()): DesktopModel[] {
  if (!existsSync(db)) return [];
  try {
    const out = execFileSync('sqlite3', ['-json', '-readonly', db, QUERY], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 }).trim();
    const rows = (out ? JSON.parse(out) : []) as Row[];
    return rows.flatMap((r) => (typeof r.provider === 'string' && typeof r.id === 'string' ? [{ provider: r.provider, id: r.id, levels: levelsOf(r.levels) }] : []));
  } catch {
    return [];
  }
}

/**
 * Adds the price and the release date to the PI-Desktop models. hk adds no model that PI-Desktop does not give.
 * @param usable - The models that PI-Desktop lets a subagent use.
 * @param facts - The price and the release date of each known model, by `provider/id`.
 * @returns The same models, with their facts.
 */
export function withDesktopModels(usable: Pick<Model, 'provider' | 'id'>[], facts: ReturnType<typeof modelFacts>): Model[] {
  return usable.map(({ provider, id }) => ({ provider, id, ...facts.get(`${provider}/${id}`) }));
}

let cached: Model[] | undefined;

/**
 * Gives the models that a PI-Desktop subagent can use, one time for each process.
 * @returns The models, with their price and release date when the model data has them. An empty list when hk cannot read them from PI-Desktop.
 */
export function desktopCatalog(): Model[] {
  cached ??= withDesktopModels(desktopModels(), modelFacts());
  return cached;
}
