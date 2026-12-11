import { git } from './git.ts';
import { jj } from './jj.ts';

/**
 * Puts git back on a branch after jj work. jj leaves git on a detached HEAD. The nearest local bookmark
 * under `@-` moves forward to `@-`, then git HEAD points to that branch. When no bookmark or more than one is found, nothing changes.
 * @param root - The root of a colocated jj repo.
 * @returns The branch name, or null when HEAD stays detached.
 */
export function attachHead(root: string): string | null {
  try {
    const names = jj(root, ['bookmark', 'list', '-r', 'heads(::@- & bookmarks())', '-T', 'if(!remote, name ++ "\\n")']).split('\n').filter(Boolean);
    if (names.length !== 1) return null;
    const name = names[0]!;
    jj(root, ['bookmark', 'set', name, '-r', '@-']);
    git(root, ['symbolic-ref', 'HEAD', `refs/heads/${name}`]);
    return name;
  } catch {
    return null;
  }
}
