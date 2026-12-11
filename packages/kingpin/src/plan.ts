import { context, effortFor } from '@eskwisit/core';
import type { Profile } from '@eskwisit/core';
import { argv, type Host } from './host.ts';
import { launchWithFallback } from './fallback.ts';
import { candidates, cliModel } from './models.ts';
import { roles, role as getRole } from '@eskwisit/core';
import { add, type Ticket } from './store.ts';

type Draft = { role: string; goal: string; paths: string[]; after?: number[] };

const PLANNER = { id: 'planner', does: 'split a request into tickets', write: [], tier: 'large' as const, commands: [], lines: [] };

export function plannerSystem(profile?: Profile): string {
  return [
    'You split one request into tickets. You do not change files.',
    'Roles:',
    ...roles(profile).map((r) => `- ${r.id}: ${r.does}`),
    'Read the code first. Each ticket has one role, a goal of max 2 sentences and the globs of the files it may change.',
    'Make tickets small and with no shared files. Use the smallest number of tickets.',
    'Add a unit-tester ticket only for specs that no other ticket writes. Add a reviewer ticket last.',
    'Reply with JSON only: [{"role":"...","goal":"...","paths":["..."],"after":[0]}]. "after" holds array indexes.',
  ].join('\n');
}

export function parseDrafts(text: string, profile?: Profile): Draft[] {
  const json = /\[[\s\S]*\]/.exec(text)?.[0];
  if (!json) throw new Error(`planner gave no JSON: ${text.slice(0, 200)}`);
  const drafts = JSON.parse(json) as Draft[];
  for (const d of drafts) {
    getRole(d.role, profile);
    if (!d.goal || !Array.isArray(d.paths)) throw new Error(`bad ticket: ${JSON.stringify(d)}`);
  }
  return drafts;
}

export function addDrafts(root: string, drafts: Draft[], profile?: Profile): Ticket[] {
  const made: Ticket[] = [];
  for (const d of drafts) {
    const after = (d.after ?? []).map((i) => made[i]?.id).filter((x): x is string => !!x);
    made.push(add(root, { role: d.role, goal: d.goal, paths: d.paths, after, draft: true }, getRole(d.role, profile).write.length > 0, profile));
  }
  return made;
}

export async function plan(profile: Profile, request: string, host: Host): Promise<Ticket[]> {
  const command = (m: string | undefined) => argv(host, PLANNER, plannerSystem(profile), `${request}\n\nContext:\n${context(profile, [])}`, m && cliModel(host, m), effortFor(PLANNER, profile));
  const res = await launchWithFallback(candidates(host, PLANNER, profile.models), command, profile.root, process.env, 15 * 60_000);
  if (res.code !== 0) throw new Error(`planner failed: ${res.text.slice(0, 300)}`);
  return addDrafts(profile.root, parseDrafts(res.text, profile), profile);
}
