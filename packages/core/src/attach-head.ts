import { git } from './git.ts';
import { FROZEN_BASE } from './frozen-base.ts';
import { jj } from './jj.ts';

const onFrozen = (root: string) => jj(root, ['log', '--no-graph', '-r', `::@- & description(exact:${JSON.stringify(`${FROZEN_BASE}\n`)})`, '-T', 'commit_id']) !== '';

const ATTACH = 'hk: attach to ';
const MOVED = new RegExp(`^(?:checkout: moving from \\S+ to |${ATTACH})(\\S+)$`);

function lastBranch(root: string, names: string[]): string | undefined {
  try {
    const log = git(root, ['reflog', 'show', 'HEAD', '-n', '500', '--format=%gs']).split('\n');
    return log.map((line) => MOVED.exec(line)?.[1]).find((name) => name !== undefined && names.includes(name));
  } catch {
    return undefined;
  }
}

/**
 * Finds the local bookmark that is nearest under `@-` of a colocated jj repo. When more than one is nearest, it is the branch that git HEAD was on last,
 * then `main`, then `master`, then the first name in the order of the alphabet.
 * @param root - The root of a colocated jj repo.
 * @returns The bookmark name, or null when no bookmark is found.
 */
export function nearestBranch(root: string): string | null {
  try {
    const names = jj(root, ['bookmark', 'list', '-r', 'heads(::@- & bookmarks())', '-T', 'if(!remote, name ++ "\\n")']).split('\n').filter(Boolean);
    if (names.length < 2) return names[0] ?? null;
    return lastBranch(root, names) ?? ['main', 'master'].find((n) => names.includes(n)) ?? names.sort()[0]!;
  } catch {
    return null;
  }
}

/**
 * Puts git back on a branch after jj work. jj leaves git on a detached HEAD. The branch moves forward to `@-`,
 * then git HEAD points to it. Without a branch name, the nearest local bookmark under `@-` is the branch.
 * When no bookmark is found, or a frozen base of an hk session is in the history of `@-`, nothing changes.
 * @param root - The root of a colocated jj repo.
 * @param branch - The branch to attach. Omit it to use the nearest bookmark.
 * @returns The branch name, or null when HEAD stays detached.
 */
export function attachHead(root: string, branch?: string): string | null {
  const name = branch ?? nearestBranch(root);
  if (!name) return null;
  try {
    if (onFrozen(root)) return null;
    jj(root, ['bookmark', 'set', name, '-r', '@-']);
    git(root, ['symbolic-ref', '-m', `${ATTACH}${name}`, 'HEAD', `refs/heads/${name}`]);
    return name;
  } catch {
    return null;
  }
}
