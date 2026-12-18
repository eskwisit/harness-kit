import { existsSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { git, usesJj, writeTree, type Profile } from '@eskwisit/core';
import { createWorkspace, isWorkspace, landTicket as landJjTicket, removeTicketWorkspace, removeWorkspace } from './jj-tree.ts';
import type { Ticket } from './store.ts';
import { landGit, type Landing } from './land-git.ts';
import { landJj } from './land-jj.ts';
import { keptLine } from './kept-line.ts';
import { moveAside } from './move-aside.ts';
import type { SessionState } from './session-state.ts';
import { ticketWork } from './ticket-work.ts';
import { create, land, removeAll as removeAllGit, removeDir, treeDir, type Tree } from './worktree.ts';

/** The result of a ticket landing: ok false carries the reason, and the id of the conflicted jj change when jj kept one. */
export type TicketLanding = { ok: boolean; out: string; change?: string };

/** How hk makes, lands and removes the folders in which agents work: git worktrees, or jj workspaces in a colocated jj repo. `remove` and `removeTickets` keep a folder with work that did not land and give a warning for it. */
export type TreeBackend = {
  name: 'git' | 'jj';
  isTree: (root: string, dir: string) => boolean;
  create: (root: string, dir: string, ignore?: string[], change?: string) => Tree;
  adopt: (root: string) => string;
  remove: (root: string, dir: string) => string | null;
  removeTickets: (root: string) => string[];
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
 * An old folder with work that did not land moves aside to `<folder>.kept-<time>`, and the tree gets a warning for it.
 * @param backend The backend.
 * @param root The main checkout.
 * @param id The ticket id.
 * @param change The conflicted jj change that a merger ticket works on.
 * @returns The folder and the tree that it started from.
 */
export function prepareTree(backend: TreeBackend, root: string, id: string, change?: string): Tree {
  const dir = treeDir(root, id);
  const kept = existsSync(dir) ? keptOld(backend, root, id, dir) : null;
  const moved = kept ? `${kept} hk moved the folder to ${moveAside(root, dir)}.` : null;
  const tree = backend.create(root, dir, [], change);
  return moved ? { ...tree, warnings: [...(tree.warnings ?? []), moved] } : tree;
}

/**
 * Removes the worktree of a ticket of hk run. A worktree with work that did not land stays, and the log gets a warning for it.
 * @param profile The repo profile.
 * @param id The ticket id.
 * @param log The log function.
 */
export function dropTree(profile: Pick<Profile, 'root'>, id: string, log: (line: string) => void): void {
  const dir = treeDir(profile.root, id);
  const kept = existsSync(dir) ? keptOld(backendFor(profile), profile.root, id, dir) : null;
  if (kept) log(`${id} warning: ${kept}`);
}

function keptOld(backend: TreeBackend, root: string, id: string, dir: string): string | null {
  const work = ticketWork(root, id, dir);
  return work ? keptLine(dir, work) : backend.remove(root, dir);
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
