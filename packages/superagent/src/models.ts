import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { Role, Tier } from '@eskwisit/core';

/** One model that the host can use. */
export type Model = { provider: string; id: string };

/** The model families of each tier, in the sequence of the check. A small family comes before a mid family that it contains. */
export const FAMILIES: [Tier, string[]][] = [
  ['small', ['haiku', 'flash-lite', 'mini', 'nano']],
  ['large', ['opus', 'pro', 'ultra']],
  ['mid', ['sonnet', 'flash']],
];

const SNAPSHOT = /(preview|latest|customtools|computer-use|research|robotics|-\d{8}$)/;

/**
 * Finds the tier of a model from the family name in its id.
 * @param id - The model id, for example `claude-opus-5-5`.
 * @returns The tier, or null when no family matches.
 */
export function tierOf(id: string): Tier | null {
  const parts = `-${id.toLowerCase()}-`;
  return FAMILIES.find(([, names]) => names.some((n) => parts.includes(`-${n}-`)))?.[0] ?? null;
}

const version = (id: string) => (id.match(/\d+/g) ?? []).map(Number);

function newer(a: string, b: string): number {
  const [x, y] = [version(a), version(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? -1) !== (y[i] ?? -1)) return (y[i] ?? -1) - (x[i] ?? -1);
  return 0;
}

/**
 * Selects the newest model of a tier, or of a family pattern, from the models that the host has.
 * @param models - The available models.
 * @param want - A tier, a family name such as `opus`, or an exact `provider/id`.
 * @param provider - The provider to use first, if it has a match.
 * @returns The `provider/id` of the model, or undefined when no model matches.
 */
export function pick(models: Model[], want: string, provider?: string): string | undefined {
  const exact = models.find((m) => `${m.provider}/${m.id}` === want || m.id === want);
  if (exact) return `${exact.provider}/${exact.id}`;
  const match = (m: Model) => (['small', 'mid', 'large'].includes(want) ? tierOf(m.id) === want : `-${m.id}-`.includes(`-${want}-`));
  const found = models.filter((m) => match(m) && !SNAPSHOT.test(m.id));
  const own = found.filter((m) => m.provider === provider);
  const best = (own.length ? own : found).sort((a, b) => newer(a.id, b.id))[0];
  return best && `${best.provider}/${best.id}`;
}

let cached: Model[] | undefined;

/**
 * Reads the models of pi from `pi --list-models`, one time for each process.
 * @returns The models, or an empty list when pi is not installed.
 */
export function piModels(): Model[] {
  if (cached) return cached;
  try {
    const out = execFileSync('pi', ['--list-models'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    cached = out.split('\n').slice(1).map((l) => l.trim().split(/\s+/)).filter((c) => c.length > 1 && c[0] && c[1]).map(([provider = '', id = '']) => ({ provider, id }));
    return cached;
  } catch {
    return [];
  }
}

/**
 * Reads the default provider of pi from its settings.
 * @returns The provider name, or undefined.
 */
export function piProvider(): string | undefined {
  const file = join(process.env['PI_CODING_AGENT_DIR'] ?? join(homedir(), '.pi', 'agent'), 'settings.json');
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { defaultProvider?: string }).defaultProvider : undefined;
}

/**
 * Gives the model of a role. The profile can set a model or a family for a role id or a tier.
 * Claude gets the family name, and Claude itself selects the newest model of the family.
 * pi gets the newest model of the tier from `pi --list-models`.
 * @param host - The agent CLI.
 * @param role - The role.
 * @param override - The `models` value of the profile.
 * @param models - The available models of pi. By default, `pi --list-models` gives them.
 * @returns The model argument for the CLI.
 */
export function modelFor(host: 'claude' | 'pi', role: Role, override: Record<string, string> = {}, models?: Model[]): string {
  const want = override[role.id] ?? override[role.tier] ?? role.tier;
  if (host === 'claude') return want === role.tier ? (FAMILIES.find(([t]) => t === role.tier)?.[1][0] ?? want) : want;
  const found = pick(models ?? piModels(), want, piProvider());
  if (!found) throw new Error(`no ${want} model in "pi --list-models". Set "models": { "${role.tier}": "<provider/id>" } in harness.json.`);
  return found;
}
