import { realpathSync } from 'node:fs';
import { agentEvents, agentsOf, role as getRole, roles, snapshot, type Profile } from '@eskwisit/core';
import { match, NOTES_GLOB } from './checks/scope.ts';
import { roleId, workEvents, type WorkEvent } from './write-ledger.ts';

/** The changed files of a role gate, by owner: the files to check, the files that other agents changed with the roles of these agents, and the files outside the scope without a known owner. */
export type Owned = { checked: string[]; others: Map<string, string[]>; unowned: string[] };

/** The role gate that asks for the owners: the role, its base, and the time in milliseconds when the role started. */
export type OwnerQuery = { role: string; base: string; since: number };

function real(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

function rolesByAgent(events: WorkEvent[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const e of events) if (e.role) out.set(e.agent, (out.get(e.agent) ?? new Set()).add(e.role));
  return out;
}

function loggedRoles(root: string, since: number): string[] {
  try {
    const here = real(root);
    const alive = agentsOf(agentEvents(root)).filter((a) => a.status === 'running' || Date.parse(a.updated) >= since);
    return alive.flatMap((a) => (a.role && a.root && !a.where && real(a.root) === here ? [roleId(a.role)] : []));
  } catch {
    return [];
  }
}

function otherScopes(profile: Profile, query: OwnerQuery, events: WorkEvent[], byAgent: Map<string, Set<string>>): string[] {
  const active = events.filter((e) => e.at >= query.since && !byAgent.get(e.agent)?.has(query.role)).flatMap((e) => [...(byAgent.get(e.agent) ?? [])]);
  const ids = new Set([...active, ...loggedRoles(profile.root, query.since)]);
  ids.delete(query.role);
  return roles(profile).filter((r) => ids.has(r.id)).flatMap((r) => r.write);
}

function scopeTest(profile: Profile, query: OwnerQuery): (path: string) => boolean {
  const { write, deny } = getRole(query.role, profile);
  let added: Set<string> | undefined;
  const isNew = (path: string) => (added ??= new Set(snapshot(profile.root, query.base).changes.filter((c) => c.status === 'A').map((c) => c.path))).has(path);
  return (path) => match(path, [NOTES_GLOB]) || ((!write.length || match(path, write)) && (!deny?.length || !match(path, deny) || isNew(path)));
}

/**
 * Splits the changed files of a role gate by the agent that changed them, from the write ledger and the agent log.
 * A file that an agent of this role wrote is checked. A file whose content is the last write of an agent with another role is left out.
 * For the other files outside the scope of the role, there is no known owner when another agent of the checkout could write them. When no such agent exists, this agent is the writer and the file is checked.
 * A protected file without a known owner is always checked.
 * @param profile - The repo profile.
 * @param query - The role, the base and the start time of the role.
 * @param current - The changed files with their content hashes.
 * @returns The files by owner.
 */
export function splitByOwner(profile: Profile, query: OwnerQuery, current: Record<string, string | null>): Owned {
  const events = workEvents(profile.root);
  const byAgent = rolesByAgent(events);
  const own = new Set(events.filter((e) => e.path && e.at >= query.since && byAgent.get(e.agent)?.has(query.role)).map((e) => e.path));
  const scopes = otherScopes(profile, query, events, byAgent);
  const inScope = scopeTest(profile, query);
  const out: Owned = { checked: [], others: new Map(), unowned: [] };
  for (const [path, hash] of Object.entries(current)) {
    const writers = events.filter((e) => e.path === path && e.hash === hash && e.at >= query.since).flatMap((e) => [...(byAgent.get(e.agent) ?? [])]);
    if (own.has(path)) out.checked.push(path);
    else if (writers.length) out.others.set(path, [...new Set(writers)]);
    else if (match(path, profile.protected) || inScope(path) || !match(path, scopes)) out.checked.push(path);
    else out.unowned.push(path);
  }
  return out;
}

/**
 * Finds the files that an agent wrote while it had a role and that did not change after that.
 * A second `hk context` of the same agent puts these files in the baseline, but the gate of the role must check them.
 * @param root - The root of the checkout.
 * @param query - The role, and the start of the search in milliseconds.
 * @param current - The changed files with their content hashes.
 * @returns The paths that the role wrote.
 */
export function writtenAsRole(root: string, query: Pick<OwnerQuery, 'role' | 'since'>, current: Record<string, string | null>): string[] {
  const active = new Map<string, string>();
  const last = new Map<string, { role?: string | undefined; hash?: string | null | undefined }>();
  for (const e of workEvents(root)) {
    if (e.role) active.set(e.agent, e.role);
    if (e.path && e.at >= query.since) last.set(e.path, { role: active.get(e.agent), hash: e.hash });
  }
  return Object.keys(current).filter((path) => last.get(path)?.role === query.role && last.get(path)?.hash === current[path]);
}
