import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** One model that the user can use, with the facts that the model data gives. */
export type Model = { provider: string; id: string; price?: number; released?: string };

type Fact = { price?: number; released?: string };
type Cost = { input?: number; output?: number };

const DESKTOP_DATA = ['/Applications/PI-Desktop.app/Contents/Resources/models.dev/api.json'];

const piDir = () => process.env['PI_CODING_AGENT_DIR'] ?? join(homedir(), '.pi', 'agent');

function readJson(file: string): unknown {
  try {
    return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
  } catch {
    return undefined;
  }
}

const priceOf = (cost?: Cost) => (typeof cost?.input === 'number' && typeof cost.output === 'number' ? cost.input + cost.output : undefined);

function addFact(facts: Map<string, Fact>, key: string, fact: Fact) {
  const now = facts.get(key) ?? {};
  facts.set(key, { price: now.price ?? fact.price, released: now.released ?? fact.released });
}

function storeFacts(facts: Map<string, Fact>) {
  const store = readJson(join(piDir(), 'models-store.json')) as Record<string, { models?: { id?: string; cost?: Cost }[] }> | undefined;
  for (const [provider, entry] of Object.entries(store ?? {})) {
    for (const m of entry.models ?? []) if (m.id) addFact(facts, `${provider}/${m.id}`, { price: priceOf(m.cost) });
  }
}

function registryFacts(facts: Map<string, Fact>, file: string) {
  const data = readJson(file) as Record<string, { models?: Record<string, { cost?: Cost; release_date?: string }> }> | undefined;
  for (const [provider, entry] of Object.entries(data ?? {})) {
    for (const [id, m] of Object.entries(entry.models ?? {})) addFact(facts, `${provider}/${id}`, { price: priceOf(m.cost), released: m.release_date });
  }
}

/**
 * Reads the price and the release date of each model from the model data on this computer:
 * the model store of pi, then the file of `HK_MODELS_DATA`, then the model data of PI-Desktop.
 * @returns The facts, by `provider/id`.
 */
export function modelFacts(): Map<string, Fact> {
  const facts = new Map<string, Fact>();
  storeFacts(facts);
  for (const file of [process.env['HK_MODELS_DATA'], ...DESKTOP_DATA]) if (file) registryFacts(facts, file);
  return facts;
}

/**
 * Reads the models that the user can use from `pi --list-models`.
 * @returns The models, or an empty list when pi is not installed.
 */
export function listedModels(): { provider: string; id: string }[] {
  try {
    const out = execFileSync('pi', ['--list-models'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return out.split('\n').slice(1).map((l) => l.trim().split(/\s+/)).filter((c) => c.length > 1 && c[0] && c[1]).map(([provider = '', id = '']) => ({ provider, id }));
  } catch {
    return [];
  }
}

let cached: Model[] | undefined;

/**
 * Gives the models of the user with their price and release date, one time for each process.
 * @returns The models. A model without data has no price and no release date.
 */
export function catalog(): Model[] {
  if (cached) return cached;
  const facts = modelFacts();
  cached = listedModels().map((m) => ({ ...m, ...facts.get(`${m.provider}/${m.id}`) }));
  return cached;
}

/**
 * Reads the default provider of pi from its settings.
 * @returns The provider name, or undefined.
 */
export function piProvider(): string | undefined {
  return (readJson(join(piDir(), 'settings.json')) as { defaultProvider?: string } | undefined)?.defaultProvider;
}
