import { spawn } from 'node:child_process';
import { existsSync, openSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { git, sessionDir, SESSIONS_DIR, type Profile, type SessionCall, type SessionHooks } from '@eskwisit/core';
import { guardMessage, readsOnly } from './guard-message.ts';
import { keptNotices } from './kept-notices.ts';
import { keptLine } from './kept-line.ts';
import { acquireLandLock, withLandLock } from './land-lock.ts';
import { isMainCheckout } from './is-main-checkout.ts';
import { moveAside } from './move-aside.ts';
import { dropSession, readSession, writeSession, type SessionState } from './session-state.ts';
import { hasWork, sessionWork } from './session-work.ts';
import { hkDir } from './store.ts';
import { sweepSessions } from './sweep-sessions.ts';
import { currentBranch, returnToBranch } from './session-branch.ts';
import { backendFor, type TreeBackend } from './tree-backend.ts';
import { withoutSession } from './without-session.ts';

/**
 * Starts `hk run` in the background. A running `hk run` holds the run lock and starts new todo tickets itself, so a second one waits for the lock and then finds nothing to do.
 * @param root The main checkout.
 */
export function startRun(root: string): void {
  const log = openSync(join(hkDir(root), 'session-run.log'), 'a');
  spawn(process.execPath, [...process.execArgv, process.argv[1] ?? 'hk', 'run'], { cwd: root, detached: true, env: withoutSession(process.env), stdio: ['ignore', log, log] }).unref();
}

const where = (dir: string) => `Your checkout is ${dir}. Run every command in ${dir}. Read and edit files only in ${dir}.`;

type Opened = { dir: string; warnings: string[] };

function open(profile: Profile, id: string): Opened | null {
  const root = profile.root;
  const dir = sessionDir(root, id);
  const backend = backendFor();
  const branch = currentBranch(profile);
  const fresh = (base: string): SessionState => ({ dir, base, touched: Date.now(), id, ...(branch ? { branch } : {}), baseCommit: git(root, ['rev-parse', 'HEAD']) });
  try {
    return withLandLock(root, () => {
      if (readSession(root, id) && backend.isTree(root, dir)) return { dir, warnings: [] };
      if (backend.isTree(root, dir)) {
        writeSession(root, id, fresh(backend.adopt(root)));
        return { dir, warnings: [] };
      }
      const moved = clearFolder(root, dir, backend);
      const tree = backend.create(root, dir, [`/${SESSIONS_DIR}/`]);
      writeSession(root, id, fresh(tree.base));
      return { dir, warnings: [...moved, ...(tree.warnings ?? [])] };
    });
  } catch {
    return null;
  }
}

function clearFolder(root: string, dir: string, backend: TreeBackend): string[] {
  if (existsSync(dir) && readdirSync(dir).length) return [`${dir} had files and was no checkout of hk. hk moved it to ${moveAside(root, dir)}.`];
  backend.remove(root, dir);
  return [];
}

function close(profile: Profile, id: string): string[] {
  const root = profile.root;
  const dir = sessionDir(root, id);
  if (!existsSync(dir)) {
    dropSession(root, id);
    return [];
  }
  const state = readSession(root, id);
  const backend = backendFor();
  const tree = backend.isTree(root, dir);
  if (!tree && readdirSync(dir).length) return [keptLine(dir, state ? 'files and no git worktree' : 'files and no session state')];
  const work = tree ? sessionWork(dir, state) : null;
  const kept = work ? keptLine(dir, work) : backend.remove(root, dir);
  if (!kept) dropSession(root, id);
  return kept ? [kept] : [];
}

const warn = (lines: string[]): void => {
  for (const line of lines) process.stderr.write(`Warning: ${line}\n`);
};

const landInto = (profile: Profile, id: string, run: (root: string) => void): string[] =>
  isMainCheckout(profile.root) ? withLandLock(profile.root, () => landLocked(profile, id, run)) : [];

function landLocked(profile: Profile, id: string, run: (root: string) => void): string[] {
  const state = readSession(profile.root, id);
  const backend = backendFor();
  if (!state || !backend.isTree(profile.root, state.dir)) return [];
  const before = hasWork(state) ? returnToBranch(profile, state) : [];
  const landing = backend.landSession(profile, state, run);
  if (landing.base) writeSession(profile.root, id, { ...state, base: landing.base, touched: Date.now(), ...(landing.baseCommit ? { baseCommit: landing.baseCommit } : {}) });
  return [...before, ...landing.lines];
}

function closeEnded(profile: Profile, id: string): string[] {
  const state = readSession(profile.root, id);
  if (state && backendFor().isTree(profile.root, state.dir) && hasWork(state)) landInto(profile, id, startRun);
  return close(profile, id);
}

/**
 * Makes the worktree of a session, at the state of the main checkout. A session that has a worktree lands its change first. The checkouts of ended sessions go, see {@link sweepSessions}.
 * @param profile The profile of the main checkout.
 * @param id The session id.
 * @returns The lines for the agent that tell the checkout of the session. No lines when hk cannot make a worktree.
 */
export function startSession(profile: Profile, id: string): string[] {
  if (!isMainCheckout(profile.root)) return [];
  const opened = open(profile, id);
  if (!opened) return [];
  const lines = landInto(profile, id, startRun);
  const kept = sweepSessions(profile.root, id, (name) => closeEnded(profile, name));
  return [where(opened.dir), ...opened.warnings.map((w) => `Warning: ${w}`), 'hk lands your change in the main checkout at the end of each turn and merges conflicts itself. Do not merge and do not tell the user to merge.', ...lines, ...kept];
}

/**
 * Lands the change of a session worktree into the main checkout with a three-way merge, and pulls the other changes of the main checkout into the worktree.
 * On a conflict, the change goes to a merger ticket and `hk run` starts in the background.
 * @param profile The profile of the main checkout.
 * @param id The session id.
 * @param run Starts `hk run` in the background.
 * @returns The lines for the agent, empty when the change landed and nothing else changed.
 */
export const landSession = (profile: Profile, id: string, run: (root: string) => void = startRun): string[] => landInto(profile, id, run);

/**
 * Lands the change of a session and removes its worktree.
 * A worktree with work that did not land after the landing stays with its session state, so that a later start or sweep lands it, and stderr gets a warning.
 * A change that went to a merger ticket landed for this purpose.
 * @param profile The profile of the main checkout.
 * @param id The session id.
 * @param run Starts `hk run` in the background.
 */
export function endSession(profile: Profile, id: string, run: (root: string) => void = startRun): void {
  if (!isMainCheckout(profile.root)) return;
  withLandLock(profile.root, () => {
    landInto(profile, id, run);
    warn(keptNotices(profile.root, close(profile, id)));
  });
}

/**
 * Checks a tool call of a session. The first call that changes the main checkout makes the worktree when the session start did not. A read makes no worktree.
 * @param profile The profile of the main checkout.
 * @param id The session id.
 * @param call The tool call.
 * @returns The correction of the call, the message that denies it, or null when the call can run.
 */
export function guardSession(profile: Profile, id: string, call: SessionCall): ReturnType<SessionHooks['guard']> {
  const dir = sessionDir(profile.root, id);
  if (process.env['HK_TICKET']) return null;
  if (readsOnly(call.tool)) return existsSync(join(dir, '.git')) ? guardMessage(profile.root, dir, call) : null;
  if (!guardMessage(profile.root, dir, call) || !isMainCheckout(profile.root)) return null;
  const mine = existsSync(dir) && readSession(profile.root, id) ? dir : open(profile, id)?.dir;
  return mine ? guardMessage(profile.root, mine, call) : null;
}

/**
 * Holds the land lock of the repo, so that a writer to the main checkout waits for a session landing.
 * @param profile The profile of the main checkout.
 * @returns The function that releases the lock.
 */
export const lockLanding = (profile: Profile): (() => void) => acquireLandLock(profile.root);

/** The session hooks of the kingpin harness. */
export const session: SessionHooks = { start: startSession, guard: guardSession, lock: lockLanding, land: (p, id) => landSession(p, id), end: (p, id) => endSession(p, id) };
