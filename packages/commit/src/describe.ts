import { attachHead, jj, jjSigning, usesJj } from '@eskwisit/core';
import type { Profile } from '@eskwisit/core';
import { fillAuthor } from './fill-author.ts';
import { clean, validate } from './commit.ts';

/**
 * Gives a new message to an existing jj commit, with the same checks as a new commit.
 * jj refuses to change an immutable commit, for example a commit on a pushed branch.
 * @param profile - The repo profile.
 * @param rev - The jj revision of the commit.
 * @param message - The new commit message.
 * @returns The change id and the first line of the new message.
 */
export function describe(profile: Profile, rev: string, message: string): string {
  const errors = validate(message, profile);
  if (errors.length) throw new Error(errors.join('\n'));
  if (!usesJj(profile)) throw new Error('hk commit describe needs jj. In a git repo, make a new commit with hk commit.');
  if (!rev) throw new Error('give the revision: hk commit describe <rev> -m "<type>(<scope>): <summary>"');
  const change = jj(profile.root, ['log', '--no-graph', '-r', rev, '-T', 'change_id']);
  fillAuthor(profile.root, change);
  const sign = profile.commit.sign !== false;
  jj(profile.root, [...(sign ? jjSigning(profile.root) : []), 'describe', '-r', change, '-m', clean(message)]);
  const line = jj(profile.root, ['log', '--no-graph', '-r', change, '-T', 'change_id.short() ++ " " ++ description.first_line()']);
  attachHead(profile.root);
  return line;
}
