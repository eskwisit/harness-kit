import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { hookStateFile as stateFile } from '@eskwisit/core';

/** What the hook keeps for one session: the number of blocked stops in this turn, the protected files that the Stop checks accept, the lines for the agent that wait for its next prompt, and whether the session ran `hk context`. `folders` is from old hk versions and has no function. */
export type HookState = { folders?: string[]; blocks: number; known?: string[]; news?: string[]; context?: boolean };

/**
 * Reads the hook state of a session. A file that hk cannot read gives a new state, so that a hook still gives its output.
 * @param session - The session id.
 * @returns The saved state, or a new state.
 */
export function readState(session: string): HookState {
  try {
    const state = JSON.parse(readFileSync(stateFile(session), 'utf8')) as HookState | null;
    return state && typeof state === 'object' ? { ...state, blocks: Number(state.blocks) || 0 } : { blocks: 0 };
  } catch {
    return { blocks: 0 };
  }
}

/**
 * Saves the hook state of a session. It replaces the file in one step, so that a parallel hook process never reads a part of it.
 * An error does not stop the hook, except when the state has blocked stops: without that count, the Stop hook would block without an end.
 * @param session - The session id.
 * @param state - The state.
 */
export function writeState(session: string, state: HookState): void {
  const file = stateFile(session);
  const next = `${file}.${process.pid}.tmp`;
  try {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    writeFileSync(next, JSON.stringify(state));
    renameSync(next, file);
  } catch (e) {
    rmSync(next, { force: true });
    if (state.blocks > 0) throw e;
    process.stderr.write(`hk hook: cannot save the session state: ${(e as Error).message}\n`);
  }
}
