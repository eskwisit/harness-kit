import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** What the hook keeps for one session: the folders with gotchas shown, the number of blocked stops in this turn, the protected files that the Stop checks accept, the lines for the agent that wait for its next prompt, and whether the session ran `hk context`. */
export type HookState = { folders: string[]; blocks: number; known?: string[]; news?: string[]; context?: boolean };

const stateFile = (session: string) => join(tmpdir(), 'hk-hook', `${session.replace(/[^\w-]/g, '_')}.json`);

/**
 * Reads the hook state of a session.
 * @param session - The session id.
 * @returns The saved state, or a new state.
 */
export function readState(session: string): HookState {
  const file = stateFile(session);
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as HookState) : { folders: [], blocks: 0 };
}

/**
 * Saves the hook state of a session.
 * @param session - The session id.
 * @param state - The state.
 */
export function writeState(session: string, state: HookState): void {
  mkdirSync(dirname(stateFile(session)), { recursive: true, mode: 0o700 });
  writeFileSync(stateFile(session), JSON.stringify(state));
}
