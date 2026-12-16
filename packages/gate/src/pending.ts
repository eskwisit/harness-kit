import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** One gate failure that no stored gotcha matched: the role, the check, the signature, the normalized error and the failing paths. */
export type PendingFailure = { role: string; check: string; sig: string; text: string; paths: string[] };

const MAX = 5;

const pendingFile = (session: string) => join(tmpdir(), 'hk-hook', `${session.replace(/[^\w-]/g, '_')}.pending.json`);

/**
 * Reads the unresolved gate failures of a session.
 * @param session - The session id.
 * @returns The failures, oldest first.
 */
export function readPending(session: string): PendingFailure[] {
  const file = pendingFile(session);
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as PendingFailure[]) : [];
}

/**
 * Saves the unresolved gate failures of a session. It keeps the newest 5 and removes the file when none stay.
 * @param session - The session id.
 * @param failures - The failures, oldest first.
 */
export function writePending(session: string, failures: PendingFailure[]): void {
  const file = pendingFile(session);
  if (!failures.length) return rmSync(file, { force: true });
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, JSON.stringify(failures.slice(-MAX)));
}

/**
 * Adds a failure to the pending list of a session. A failure with the same signature moves to the newest place.
 * @param session - The session id.
 * @param failure - The failure.
 */
export function addPending(session: string, failure: PendingFailure): void {
  writePending(session, [...readPending(session).filter((f) => f.sig !== failure.sig), failure]);
}
