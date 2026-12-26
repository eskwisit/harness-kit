import { relative, resolve } from 'node:path';
import { BASELINE_TTL_MS, dirtyHashes, readBaseline, splitByBaseline, type Profile } from '@eskwisit/core';
import { splitByOwner, writtenAsRole, type Owned } from './split-by-owner.ts';

const MAX_NAMES = 20;

const count = (n: number) => `${n} file${n === 1 ? '' : 's'}`;
const names = (list: string[]) => [...list.slice(0, MAX_NAMES), ...(list.length > MAX_NAMES ? [`and ${list.length - MAX_NAMES} more`] : [])].join(', ');

function report(role: string, owned: Owned, out: (line: string) => void): void {
  const others = [...owned.others].map(([path, by]) => `${path} (${by.join(', ')})`);
  if (others.length) out(`gate ${role}: left out ${count(others.length)} that other agents changed: ${names(others)}`);
  const n = owned.unowned.length;
  if (n) out(`gate ${role}: notice: ${count(n)} outside the scope of ${role} ${n === 1 ? 'has' : 'have'} no known owner, not checked here: ${names(owned.unowned)}. The gate for role all checks ${n === 1 ? 'it' : 'them'}.`);
}

/**
 * Selects the files that a role gate checks: the given files, else the changes after `hk context --role`, without the files of the other agents in the checkout.
 * It prints the files that it leaves out. The gate for role `all` checks each changed file.
 * @param profile - The repo profile.
 * @param query - The role, the base and the files that the user gave.
 * @param out - Prints one line.
 * @returns The paths, or undefined for all the changes.
 */
export function gateFiles(profile: Profile, query: { role: string; base: string; given: string[] }, out: (line: string) => void): string[] | undefined {
  const { role, base, given } = query;
  if (given.length) return given.map((f) => relative(profile.root, resolve(f)));
  if (role === 'all') return undefined;
  const baseline = readBaseline(profile.root, role, base);
  const current = dirtyHashes(profile.root, base);
  const split = baseline ? splitByBaseline(baseline, current) : { skipped: [], checked: Object.keys(current) };
  const dayAgo = Date.now() - BASELINE_TTL_MS;
  const mine = new Set(split.skipped.length ? writtenAsRole(profile.root, { role, since: dayAgo }, Object.fromEntries(split.skipped.map((path) => [path, current[path] ?? null]))) : []);
  const skipped = split.skipped.filter((path) => !mine.has(path));
  const checked = split.checked;
  if (baseline) out(`gate ${role}: skipped ${skipped.length} pre-existing change${skipped.length === 1 ? '' : 's'} from the baseline of hk context`);
  const since = baseline ? Date.parse(baseline.at) : dayAgo;
  const owned = splitByOwner(profile, { role, base, since }, Object.fromEntries(checked.map((path) => [path, current[path] ?? null])));
  owned.checked.push(...mine);
  report(role, owned, out);
  return baseline || owned.checked.length < checked.length ? owned.checked : undefined;
}
