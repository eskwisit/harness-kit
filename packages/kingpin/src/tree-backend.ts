import { existsSync, realpathSync } from 'node:fs';
import { git, type Profile } from '@eskwisit/core';
import type { Ticket } from './store.ts';
import { landGit, type Landing } from './land-git.ts';
import { keptNotices } from './kept-notices.ts';
import { keptLine } from './kept-line.ts';
import { moveAside } from './move-aside.ts';
import type { SessionState } from './session-state.ts';
import { ticketWork } from './ticket-work.ts';
import { create, land, removeAll, removeDir, treeDir, type Tree } from './worktree.ts';

/** The result of a ticket landing: ok false carries the reason. */
export type TicketLanding = { ok: boolean; out: string };

/** How hk makes, lands and removes the git worktrees in which agents work. `remove` and `removeTickets` keep a folder with work that did not land and give a warning for it. */
export type TreeBackend = {
  name: 'git';
  isTree: (root: string, dir: string) => boolean;
  create: (root: string, dir: string, ignore?: string[]) => Tree;
  adopt: (root: string) => string;
  remove: (root: string, dir: string) => string | null;
  removeTickets: (root: string) => string[];
  landSession: (profile: Profile, state: SessionState, run: (root: string) => void) => Landing;
  landTicket: (root: string, t: Ticket) => TicketLanding;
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
  removeTickets: (root) => removeAll(root),
  landSession: landGit,
  landTicket: (root, t) => land(root, t.base!, t.proof!.tree),
};

/**
 * Gives how hk makes the folders of agents: always git worktrees. A `.jj` folder in the repo changes nothing.
 * @returns The git backend.
 */
export const backendFor = (): TreeBackend => gitBackend;

/**
 * Makes the folder of a ticket in a fresh state. An old folder of the same ticket goes first.
 * An old folder with work that did not land moves aside to `<folder>.kept-<time>`, and the tree gets a warning for it.
 * @param backend The backend.
 * @param root The main checkout.
 * @param id The ticket id.
 * @returns The folder and the tree that it started from.
 */
export function prepareTree(backend: TreeBackend, root: string, id: string): Tree {
  const dir = treeDir(root, id);
  const kept = existsSync(dir) ? keptOld(backend, root, id, dir) : null;
  const moved = kept ? `${kept} hk moved the folder to ${moveAside(root, dir)}.` : null;
  const tree = backend.create(root, dir, []);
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
  const kept = existsSync(dir) ? keptOld(backendFor(), profile.root, id, dir) : null;
  for (const line of kept ? keptNotices(profile.root, [kept]) : []) log(`${id} warning: ${line}`);
}

function keptOld(backend: TreeBackend, root: string, id: string, dir: string): string | null {
  const work = ticketWork(root, id, dir);
  return work ? keptLine(dir, work) : backend.remove(root, dir);
}
