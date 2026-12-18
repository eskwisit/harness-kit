import { git, resolveBase, type Profile } from '@eskwisit/core';
import { proveWithGate } from './prove-with-gate.ts';
import { add, get, save, type Ticket } from './store.ts';

/** The result of a merge gate: it passed, it failed and queued fix tickets, or it failed and the run must stop. */
export type GateOutcome = 'pass' | 'fixes' | 'stop';

/** The failed step of a merge gate. */
export type FailedStep = { name: string; out: string };

const MAX_FIX_DEPTH = 2;
const OUTPUT_LIMIT = 8000;
const PATH = /(?:[\w.@-]+\/)+[\w.@-]+\.\w+/g;

const changedFiles = (root: string, t: Ticket): string[] => (t.base && t.proof?.tree ? git(root, ['diff', '--name-only', t.base, t.proof.tree]).split('\n').filter(Boolean) : []);

const packageDir = (path: string) => path.split('/').slice(0, 2).join('/');

const depth = (root: string, t: Ticket): number => {
  let n = 0;
  for (let cur = t; cur.fixOf; n++) cur = get(root, cur.fixOf);
  return n;
};

/**
 * Finds the landed tickets that own the files that a failed gate step named. A ticket owns a file when its change has the file, or else a file in the same package folder. The last landed ticket wins.
 * @param root - The main checkout.
 * @param landed - The tickets landed since the last passing merge gate, in landing order.
 * @param out - The output of the failed step.
 * @returns The owner tickets, each one time.
 */
export function attribute(root: string, landed: Ticket[], out: string): Ticket[] {
  const changes = landed.map((t) => ({ t, files: changedFiles(root, t) })).reverse();
  const owners = new Set<Ticket>();
  for (const path of new Set(out.match(PATH) ?? [])) {
    const owner = changes.find((c) => c.files.includes(path)) ?? changes.find((c) => c.files.some((f) => packageDir(f) === packageDir(path)));
    if (owner) owners.add(owner.t);
  }
  return [...owners];
}

const fixGoal = (owner: Ticket, step: FailedStep): string =>
  [`Fix merge gate failure after ${owner.id}: ${owner.goal.split('\n')[0]}`, `Failed step: ${step.name}`, step.out.slice(0, OUTPUT_LIMIT), `Report of ${owner.id}:`, owner.report ?? ''].join('\n');

/**
 * Handles a failed merge gate: queues one fix ticket for each owner of the failure, or one implementer ticket when no ticket owns it. When an owner is already at the fix depth limit, marks the landed tickets failed.
 * @param profile - The repo profile.
 * @param landedIds - The ids of the tickets landed since the last passing merge gate.
 * @param step - The failed step.
 * @param log - The run log.
 * @returns `fixes` when fix tickets are queued, `stop` when the depth limit stopped the run.
 */
export function queueFixes(profile: Profile, landedIds: string[], step: FailedStep, log: (line: string) => void): GateOutcome {
  const root = profile.root;
  const landed = landedIds.map((id) => get(root, id));
  const owners = attribute(root, landed, step.out);
  const targets = owners.length ? owners : landed;
  if (targets.some((t) => depth(root, t) >= MAX_FIX_DEPTH)) {
    for (const t of targets) save(root, { ...t, status: 'failed', note: `merge gate still fails after ${MAX_FIX_DEPTH} fix rounds: ${step.name}` });
    log(`merge gate: still fails after ${MAX_FIX_DEPTH} fix rounds at ${step.name}`);
    return 'stop';
  }
  const queue = (role: string, goal: string, paths: string[], of: Ticket) => {
    const fix = add(root, { role, goal, paths, fixOf: of.id }, true, profile);
    log(`merge gate: fail at ${step.name}, ${fix.id} ${role} fix added for ${of.id}`);
  };
  if (owners.length) {
    for (const o of owners) queue(o.role, fixGoal(o, step), o.paths, o);
    return 'fixes';
  }
  const last = landed.at(-1);
  if (!last) return 'stop';
  queue('implementer', fixGoal(last, step), [...new Set(landed.flatMap((t) => t.paths))], last);
  return 'fixes';
}

/**
 * Runs the merge gate `all --base` for the tickets landed since the last passing merge gate.
 * @param profile - The repo profile.
 * @param bin - The folder of the hk shim.
 * @param landedIds - The ids of the landed tickets.
 * @param log - The run log.
 * @returns The outcome of the gate.
 */
export async function runMergeGate(profile: Profile, bin: string, landedIds: string[], log: (line: string) => void): Promise<GateOutcome> {
  const final = await proveWithGate(bin, profile.root, ['all', '--base', resolveBase(profile.root, profile.base)]);
  if (final.ok) {
    log('merge gate: pass');
    return 'pass';
  }
  const failed = final.steps.find((s) => !s.ok);
  const step = { name: failed?.name ?? 'gate', out: failed?.out ?? '' };
  return queueFixes(profile, landedIds, step, log);
}

/**
 * Batches the merge gate by wave: the gate runs when the pool drains, not after each ticket.
 * @param prove - Runs the merge gate for the landed ticket ids.
 * @returns The wave: `land` records landed ids, `settle` runs the gate when the pool is drained, `flush` runs it at once, `pending` lists the ids not yet proved.
 */
export function waveGate(prove: (ids: string[]) => Promise<GateOutcome>) {
  let pending: string[] = [];
  const flush = async (): Promise<GateOutcome> => {
    if (!pending.length) return 'pass';
    const outcome = await prove(pending);
    if (outcome === 'pass') pending = [];
    return outcome;
  };
  return {
    land: (ids: string[]) => void (pending = [...new Set([...pending, ...ids])]),
    settle: (drained: boolean): Promise<GateOutcome> => (drained ? flush() : Promise.resolve('pass')),
    flush,
    pending: () => pending,
  };
}
