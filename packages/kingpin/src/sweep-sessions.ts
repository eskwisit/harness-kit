import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { hookStateFile, piAlive, sessionAlive, sessionName, SESSIONS_DIR } from '@eskwisit/core';
import { withLandLock } from './land-lock.ts';
import { pathAge } from './path-age.ts';
import { readSession, sessionIds, writeSession, type SessionState } from './session-state.ts';
import { hasUnsavedVersions } from './has-unsaved-versions.ts';

const DAY = 24 * 3600 * 1000;
const STALE_MS = 7 * DAY;
const BUDGET_MS = 10_000;

function ended(id: string, state: SessionState, now: number): boolean {
  const app = piAlive(id);
  if (app === false) return true;
  if (now - state.touched < STALE_MS) return false;
  return app ? (pathAge(hookStateFile(id), now) ?? 0) > STALE_MS : !sessionAlive(id);
}

function endedState(root: string, name: string, now: number): SessionState | null {
  try {
    const state = readSession(root, name);
    return state && ended(state.id ?? name, state, now) ? state : null;
  } catch {
    return null;
  }
}

function stays(root: string, name: string, state: SessionState, close: (name: string) => string[]): boolean {
  try {
    return (existsSync(state.dir) && hasUnsavedVersions(root, state.dir, state.base)) || close(name).length > 0;
  } catch {
    return true;
  }
}

function check(root: string, name: string, now: number, close: (name: string) => string[]): boolean {
  return withLandLock(root, () => {
    const state = endedState(root, name, now);
    if (!state || !stays(root, name, state, close)) return false;
    writeSession(root, name, { ...(readSession(root, name) ?? state), swept: now });
    return true;
  });
}

const keptCount = (root: string, names: string[], now: number): string => {
  const count = names.filter((name) => endedState(root, name, now)?.swept).length;
  return `hk keeps ${count} old session ${count === 1 ? 'checkout' : 'checkouts'} in ${join(root, SESSIONS_DIR)}: they hold work that is not in git. Tell the user this count.`;
};

/**
 * Closes the session checkouts whose session ended, and keeps each checkout with work that did not land or with file versions that no other place has.
 * A pi session ended when its process is gone, or when its process runs but the session had no landing and no hook event for 7 days. Another session ended after the same idle time.
 * The oldest check goes first and a checkout that stays gets its next check after one day, so that it does not hold up the others. The sweep starts no new checkout after its time budget.
 * @param root The main checkout.
 * @param keep The session id that starts now.
 * @param close Lands and removes one session, and gives lines when its checkout stays.
 * @param budgetMs The time budget in milliseconds.
 * @returns One line with the count of the checkouts that stay, or none when this sweep kept no checkout.
 */
export function sweepSessions(root: string, keep: string, close: (name: string) => string[], budgetMs: number = BUDGET_MS): string[] {
  const now = Date.now();
  const names = sessionIds(root).filter((name) => name !== sessionName(keep));
  const due = names
    .map((name) => ({ name, state: endedState(root, name, now) }))
    .filter(({ state }) => state && now - (state.swept ?? 0) >= DAY)
    .sort((a, b) => (a.state?.swept ?? 0) - (b.state?.swept ?? 0));
  let kept = false;
  for (const { name } of due) {
    if (Date.now() - now >= budgetMs) break;
    try {
      kept = check(root, name, now, close) || kept;
    } catch {
      break;
    }
  }
  return kept ? [keptCount(root, names, now)] : [];
}
