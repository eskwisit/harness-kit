import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { git, writeTree } from '@eskwisit/core';
import { isEmpty } from './jj-ops.ts';
import { get, type Status, type Ticket } from './store.ts';
import { workspaceName } from './workspace-name.ts';

const SAFE: Status[] = ['landed', 'done', 'merging'];

function find(root: string, id: string): Ticket | undefined {
  try {
    return get(root, id);
  } catch {
    return undefined;
  }
}

/**
 * Tells if the worktree of a ticket of hk run has work that did not land. A landed or done ticket has none, and a merging ticket gave its change to a merger ticket.
 * Another ticket has work when the tree of the folder is not the base of the ticket. A folder without a ticket base has work when its jj change is not empty or git status shows a change, or when hk cannot read it.
 * @param root The main checkout.
 * @param id The ticket id, or the name of a folder of hk run.
 * @param dir The worktree of the ticket.
 * @returns What work the folder has, or null when hk can remove it.
 */
export function ticketWork(root: string, id: string, dir: string): string | null {
  const t = find(root, id);
  if (t && SAFE.includes(t.status)) return null;
  try {
    if (t?.base) return writeTree(dir) === t.base ? null : `changes of ${id} that did not land`;
    if (existsSync(join(dir, '.jj'))) return isEmpty(root, `${workspaceName(dir)}@`) ? null : 'a jj change of no known ticket';
    return git(dir, ['status', '--porcelain']) ? 'changes of no known ticket' : null;
  } catch {
    return 'a state that hk cannot read';
  }
}
