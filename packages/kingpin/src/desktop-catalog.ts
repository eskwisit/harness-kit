import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { catalog, modelFacts, type Model } from './catalog.ts';

const desktopDb = () => process.env['HK_PI_DESKTOP_DB'] ?? join(homedir(), '.pi-desktop', 'pi.sqlite');

/**
 * Reads the providers that are on in PI-Desktop.
 * @param db - The database file of PI-Desktop.
 * @returns The vendor key of each provider, for example `anthropic`. An empty list when PI-Desktop or sqlite3 is not installed.
 */
export function desktopProviders(db: string = desktopDb()): string[] {
  if (!existsSync(db)) return [];
  try {
    const out = execFileSync('sqlite3', ['-readonly', db, 'select distinct vendor_key from providers where enabled = 1'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 });
    return out.split('\n').map((l) => l.trim()).filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Gives the models of the PI-Desktop providers: the models of pi and the known models of these providers. PI-Desktop cannot start a subagent on a model of a different provider.
 * @param listed - The models of pi.
 * @param providers - The vendor keys of the PI-Desktop providers. An empty list keeps all models of pi.
 * @param facts - The price and the release date of each known model, by `provider/id`.
 * @returns The models of pi of the PI-Desktop providers, then the other models of these providers.
 */
export function withDesktopModels(listed: Model[], providers: string[], facts: ReturnType<typeof modelFacts>): Model[] {
  const own = providers.length ? listed.filter((m) => providers.includes(m.provider)) : listed;
  const known = new Set(own.map((m) => `${m.provider}/${m.id}`));
  const added = [...facts.entries()]
    .map(([key, fact]): Model => ({ provider: key.slice(0, key.indexOf('/')), id: key.slice(key.indexOf('/') + 1), ...fact }))
    .filter((m) => providers.includes(m.provider) && !known.has(`${m.provider}/${m.id}`));
  return [...own, ...added];
}

let cached: Model[] | undefined;

/**
 * Gives the models that a PI-Desktop subagent can use, one time for each process: the models of pi and the models of the providers of PI-Desktop.
 * @returns The models, with their price and release date when the model data has them.
 */
export function desktopCatalog(): Model[] {
  cached ??= withDesktopModels(catalog(), desktopProviders(), modelFacts());
  return cached;
}
