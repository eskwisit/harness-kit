import { existsSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { git, usesJj, writeTree, type Profile } from '@eskwisit/core';
import { createWorkspace, isWorkspace, landTicket as landJjTicket, removeTicketWorkspace, removeWorkspace } from './jj-tree.ts';
import type { Ticket } from './store.ts';
import { landGit, type Landing } from './land-git.ts';
import { landJj } from './land-jj.ts';
import type { SessionState } from './session-state.ts';
import { create, land, removeAll as removeAllGit, removeDir, treeDir, type Tree } from './worktree.ts';

/** The result of a ticket landing: ok false carries the reason, and the id of the conflicted jj change when jj kept one. */
export type TicketLanding = { ok: boolean; out: string; change?: string };

/** How hk makes, lands and removes the folders in which agents work: git worktrees, or jj workspaces in a colocated jj repo. */
export type TreeBackend = {
  name: 'git' | 'jj';
  isTree: (root: string, dir: string) => boolean;
  create: (root: string, dir: string, ignore?: string[], change?: string) => Tree;
  adopt: (root: string) => string;
  remove: (root: string, dir: string) => void;
  removeTickets: (root: string) => void;
  landSession: (profile: Profile, state: SessionState, run: (root: string) => void) => Landing;
  landTicket: (root: string, t: Ticket, message: string, sign: boolean) => TicketLanding;
};

const isGitTree = (_root: string, dir: string): boolean => {
  try {
    return existsSync(dir) && realpathSync(git(dir, ['rev-parse', '--show-toplevel'])) === realpathSync(dir);
  } catch {
    return false;
  }
};

const gitBackend: TreeBackend = {
  name: 'git',
  isTree: isGitTree,
  create: (root, dir, ignore) => create(root, dir, ignore),
  adopt: (root) => git(root, ['rev-parse', 'HEAD^{tree}']),
  remove: removeDir,
  removeTickets: (root) => removeAllGit(root),
  landSession: landGit,
  landTicket: (root, t) => land(root, t.base!, t.proof!.tree),
};

const jjBackend: TreeBackend = {
  name: 'jj',
  isTree: (root, dir) => existsSync(dir) && isWorkspace(root, dir),
  create: createWorkspace,
  adopt: writeTree,
  remove: removeWorkspace,
  removeTickets: (root) => removeAllGit(root, removeTicketWorkspace),
  landSession: landJj,
  landTicket: landJjTicket,
};

/**
 * Picks how hk makes the folders of agents. It uses jj workspaces when `usesJj` is true, else git worktrees.
 * @param profile The repo profile.
 * @returns The backend.
 */
export const backendFor = (profile: Pick<Profile, 'root'>): TreeBackend => (usesJj(profile) ? jjBackend : gitBackend);

/**
 * Makes the folder of a ticket in a fresh state. An old folder of the same ticket goes first.
 * @param backend The backend.
 * @param root The main checkout.
 * @param id The ticket id.
 * @param change The conflicted jj change that a merger ticket works on.
 * @returns The folder and the tree that it started from.
 */
export function prepareTree(backend: TreeBackend, root: string, id: string, change?: string): Tree {
  const dir = treeDir(root, id);
  if (existsSync(dir)) backend.remove(root, dir);
  return backend.create(root, dir, [], change);
}

/**
 * Picks the backend that made the folder of a session. A session state without a backend is detected from its folder.
 * @param profile The repo profile.
 * @param state The state of the session.
 * @returns The backend of the session.
 */
export function backendOf(profile: Pick<Profile, 'root'>, state: SessionState): TreeBackend {
  if (state.backend) return state.backend === 'jj' ? jjBackend : gitBackend;
  if (existsSync(join(state.dir, '.jj')) && isWorkspace(profile.root, state.dir)) return jjBackend;
  return isGitTree(profile.root, state.dir) ? gitBackend : backendFor(profile);
}
