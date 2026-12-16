import { jj } from '@eskwisit/core';

/**
 * Sets the author of a jj change to the configured user when its author name or email is empty.
 * @param root - The folder of the repo.
 * @param rev - The jj revision of the change.
 */
export function fillAuthor(root: string, rev: string): void {
  const author = jj(root, ['log', '--no-graph', '-r', rev, '-T', 'author.name() ++ "\\n" ++ author.email()']).split('\n');
  if (author[0]?.trim() && author[1]?.trim()) return;
  jj(root, ['metaedit', '-r', rev, '--update-author']);
}
