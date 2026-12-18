import { execFileSync } from 'node:child_process';
import { DIFF, git, gitRaw, type Profile } from '@eskwisit/core';
import { logWorker } from './log-worker.ts';
import { add, get, save, type Ticket } from './store.ts';

/** The most merger tickets in one chain: a merger that conflicts at this level stays in status conflict. */
export const MAX_MERGE_DEPTH = 2;

const MARKER = /^\+(<{7}|>{7})( |$)/m;

const pinRef = (id: string, part: 'base' | 'tree') => `refs/hk/merge/${id}/${part}`;

/**
 * Adds a merger ticket. The change of the ticket is the diff from the tree `base` to the tree `tree`.
 * Without a jj change, the two trees get the refs `refs/hk/merge/<id>/base` and `refs/hk/merge/<id>/tree`, so that git gc keeps them until the merger lands.
 * @param profile - The repo profile.
 * @param m - The change to merge: its git tree ids, the goal text, the paths, the ticket that conflicted and, under jj, the id of the conflicted jj change.
 * @returns The new ticket, in status todo.
 */
export function queueMerge(profile: Profile, m: { base: string; tree: string; goal: string; paths: string[]; of?: string; change?: string }): Ticket {
  const t = add(profile.root, { role: 'merger', goal: m.goal, paths: m.paths, merge: { base: m.base, tree: m.tree, ...(m.change ? { change: m.change } : {}) }, ...(m.of ? { mergeOf: m.of } : {}) }, true, profile);
  if (!m.change) {
    git(profile.root, ['update-ref', pinRef(t.id, 'base'), m.base]);
    git(profile.root, ['update-ref', pinRef(t.id, 'tree'), m.tree]);
  }
  return t;
}

/**
 * Removes the refs that keep the trees of a merger ticket. It does nothing for a ticket without such refs.
 * @param root - The main checkout.
 * @param id - The ticket id.
 */
export function unpinMerge(root: string, id: string): void {
  for (const part of ['base', 'tree'] as const) {
    try {
      git(root, ['update-ref', '-d', pinRef(id, part)]);
    } catch {
      continue;
    }
  }
}

/**
 * Counts the merger tickets in the chain of a ticket, the ticket included.
 * @param root - The main checkout.
 * @param t - The ticket.
 * @returns The number of merger tickets, 0 for a ticket that is no merger.
 */
export function mergeDepth(root: string, t: Ticket): number {
  let n = 0;
  for (let cur: Ticket | undefined = t; cur?.merge; cur = cur.mergeOf ? safeGet(root, cur.mergeOf) : undefined) n++;
  return n;
}

function safeGet(root: string, id: string): Ticket | undefined {
  try {
    return get(root, id);
  } catch {
    return undefined;
  }
}

/**
 * Marks the tickets that a landed merger ticket resolved as landed, and removes the refs that kept the trees of the merger tickets in the chain.
 * @param root - The main checkout.
 * @param t - The merger ticket that landed.
 * @returns The ids of the tickets that changed to landed.
 */
export function resolveChain(root: string, t: Ticket): string[] {
  const ids: string[] = [];
  for (let cur = t.mergeOf ? safeGet(root, t.mergeOf) : undefined; cur && cur.status === 'merging'; cur = cur.mergeOf ? safeGet(root, cur.mergeOf) : undefined) {
    save(root, { ...cur, status: 'landed', note: `merged by ${t.id}` });
    ids.push(cur.id);
  }
  for (const id of [t.id, ...ids]) unpinMerge(root, id);
  return ids;
}

/** The result of applying a merger change: the git output, the files that need a resolution and whether anything was applied. */
export type MergeResult = { out: string; conflicted: string[] };

const PATCH_LIMIT = 20_000;

/**
 * Gives the text of the change between two trees, cut at a limit.
 * @param dir - A checkout that has the two trees.
 * @param m - The base and tree of the change.
 * @returns The diff text, with a note when it was cut.
 */
export function patchText(dir: string, m: { base: string; tree: string }): string {
  const text = gitRaw(dir, [...DIFF, m.base, m.tree]);
  if (text.length <= PATCH_LIMIT) return text;
  return `${text.slice(0, PATCH_LIMIT)}\n[patch cut at ${PATCH_LIMIT} of ${text.length} characters: git diff ${m.base} ${m.tree} gives all of it]`;
}

function tryApply(dir: string, args: string[], patch: string): string | undefined {
  try {
    execFileSync('git', ['apply', '--whitespace=nowarn', ...args, '-'], { cwd: dir, input: patch, stdio: ['pipe', 'pipe', 'pipe'] });
    return undefined;
  } catch (e) {
    const err = e as { stderr?: Buffer; stdout?: Buffer };
    return `${err.stderr ?? ''}${err.stdout ?? ''}`.trim() || 'git apply failed';
  }
}

const lines = (text: string): string[] => text.split('\n').filter(Boolean);

/**
 * Applies the change of a merger ticket to its worktree with a three-way merge. Conflicts stay in the files as markers.
 * When git rejects the whole patch, it applies the hunks that fit and leaves the others in .rej files.
 * @param dir - The worktree, at the current state of the main checkout.
 * @param m - The base and tree of the change.
 * @returns The git output and the paths that need a resolution. The output is empty when the merge was clean.
 */
export function applyMerge(dir: string, m: { base: string; tree: string }): MergeResult {
  const patch = gitRaw(dir, [...DIFF, '--binary', m.base, m.tree]);
  if (!patch) return { out: '', conflicted: [] };
  git(dir, ['add', '-A', '--', '.', ':(exclude,glob)**/node_modules/**']);
  try {
    const out = tryApply(dir, ['--3way'], patch);
    if (out === undefined) return { out: '', conflicted: [] };
    const unmerged = lines(git(dir, ['diff', '--name-only', '--diff-filter=U']));
    if (unmerged.length) return { out, conflicted: unmerged };
    const rejected = tryApply(dir, ['--reject'], patch);
    const rej = lines(git(dir, ['ls-files', '-o', '--exclude-standard'])).filter((f) => f.endsWith('.rej'));
    return { out: `${out}\n${rejected ?? ''}`.trim(), conflicted: rej.map((f) => f.slice(0, -4)) };
  } finally {
    git(dir, ['reset', '-q']);
  }
}

/**
 * Finds conflict markers in the lines that a change added.
 * @param dir - A checkout that has the two trees.
 * @param base - The tree before the change.
 * @param tree - The tree after the change.
 * @param paths - The files to check.
 * @returns True when an added line in one of the files starts with a conflict marker. False when no file is given.
 */
export const hasMarkers = (dir: string, base: string, tree: string, paths: string[]): boolean =>
  paths.length > 0 && MARKER.test(gitRaw(dir, [...DIFF, '-U0', base, tree, '--', ...paths]));

/**
 * Sets the tickets that wait for a merger ticket back to conflict when that merger ends without landing.
 * @param root - The main checkout.
 * @param t - The merger ticket that failed, was blocked or was cancelled.
 * @returns The ids of the tickets that changed to conflict.
 */
export function releaseOrigins(root: string, t: Ticket): string[] {
  const ids: string[] = [];
  for (let cur = t.mergeOf ? safeGet(root, t.mergeOf) : undefined; cur && cur.status === 'merging'; cur = cur.mergeOf ? safeGet(root, cur.mergeOf) : undefined) {
    save(root, { ...cur, status: 'conflict', note: `merger ${t.id} ${t.status}, resolve by hand` });
    ids.push(cur.id);
  }
  return ids;
}

/**
 * Handles a proved ticket that does not apply to the main checkout: it queues a merger ticket and marks the ticket as merging.
 * After the depth limit of merger tickets, the ticket gets status conflict instead.
 * @param profile - The repo profile.
 * @param t - The proved ticket.
 * @param out - The git apply error.
 * @param log - The log function.
 * @param jjChange - The id of the conflicted jj change that the merger ticket resolves. Omit it for git.
 * @returns The saved ticket.
 */
export function handOver(profile: Profile, t: Ticket, out: string, log: (line: string) => void, jjChange?: string): Ticket {
  const root = profile.root;
  const first = out.split('\n')[0]!;
  const depth = mergeDepth(root, t);
  if (depth >= MAX_MERGE_DEPTH) {
    const stuck = save(root, { ...t, status: 'conflict', note: `conflict after ${depth} merger tickets, resolve by hand: ${first}` });
    logWorker(root, 'end', stuck, { note: stuck.note });
    log(`${t.id} conflict: ${stuck.note}`);
    return stuck;
  }
  const change = { base: t.base!, tree: t.proof!.tree };
  const jjId = jjChange ?? t.merge?.change;
  const goal = [`Merge ${t.id} (${t.role}): ${t.goal.split('\n')[0]}`, 'git apply error:', out.trim() || 'none', `Full change of ${t.id} (diff ${change.base}..${change.tree}), rebuild it by hand if the files hold no markers:`, patchText(root, change)].join('\n');
  save(root, { ...t, status: 'merging' });
  const merger = queueMerge(profile, { ...change, goal, paths: t.paths, of: t.id, ...(jjId ? { change: jjId } : {}) });
  const handed = save(root, { ...t, status: 'merging', note: `conflict, merger ${merger.id} queued: ${first}` });
  logWorker(root, 'end', handed, { note: handed.note });
  log(`${t.id} conflict: ${merger.id} merger added: ${first}`);
  return handed;
}
