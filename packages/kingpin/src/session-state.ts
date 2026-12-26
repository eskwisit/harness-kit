import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sessionName } from '@eskwisit/core';
import { hkDir } from './store.ts';

/** What hk keeps for one session worktree: its folder, the tree of the main checkout that the worktree last matched, the time of the last landing, the branch that the main checkout was on at the start, the commit that the session worktree last matched, the session id of the agent, and the time when a sweep last kept the worktree. Old states have no branch, no base commit and no id. */
export type SessionState = { dir: string; base: string; touched: number; branch?: string; baseCommit?: string; id?: string; swept?: number };

const folder = (root: string) => join(hkDir(root), 'sessions');

const file = (root: string, id: string) => join(folder(root), `${sessionName(id)}.json`);

/**
 * Reads the state of a session.
 * @param root The main checkout.
 * @param id The session id.
 * @returns The state, or null when the session has no worktree.
 */
export const readSession = (root: string, id: string): SessionState | null =>
  existsSync(file(root, id)) ? (JSON.parse(readFileSync(file(root, id), 'utf8')) as SessionState) : null;

/**
 * Writes the state of a session.
 * @param root The main checkout.
 * @param id The session id.
 * @param state The state.
 */
export function writeSession(root: string, id: string, state: SessionState): void {
  mkdirSync(folder(root), { recursive: true });
  writeFileSync(file(root, id), JSON.stringify(state));
}

/**
 * Removes the state of a session.
 * @param root The main checkout.
 * @param id The session id.
 */
export const dropSession = (root: string, id: string): void => rmSync(file(root, id), { force: true });

/**
 * Gives the ids of all the sessions that have a state file.
 * @param root The main checkout.
 * @returns The folder names of the sessions.
 */
export const sessionIds = (root: string): string[] =>
  existsSync(folder(root)) ? readdirSync(folder(root)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)) : [];

const landedFile = (root: string) => join(folder(root), 'landed.tree');

/**
 * Records the tree of the main checkout that a session landing produced.
 * @param root The main checkout.
 * @param tree The tree of the main checkout after the landing.
 */
export function writeLanded(root: string, tree: string): void {
  mkdirSync(folder(root), { recursive: true });
  writeFileSync(landedFile(root), tree);
}

/**
 * Reads the tree of the main checkout that the last session landing produced.
 * @param root The main checkout.
 * @returns The tree, or null when no session has landed.
 */
export const readLanded = (root: string): string | null => (existsSync(landedFile(root)) ? readFileSync(landedFile(root), 'utf8').trim() : null);
