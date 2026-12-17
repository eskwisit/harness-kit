import { statSync } from 'node:fs';
import { join } from 'node:path';
import type { Profile } from '@eskwisit/core';
import { clean, commit, HEADER, scopeOf, validate } from './commit.ts';
import { sortGroups } from './order.ts';

const TEST_FILE = /(^|\/)(tests?|__tests__)\/|\.(test|spec)\.[cm]?[jt]sx?$/;
const DOC_FILE = /\.(md|mdx)$/;

type Part = { scope: string; paths: string[] };

function isFolder(root: string, path: string): boolean {
  try {
    return statSync(join(root, path)).isDirectory();
  } catch {
    return false;
  }
}

function groupPaths(profile: Profile, paths: string[]): Part[] {
  const groups = new Map<string, string[]>();
  for (const path of paths) {
    const scope = scopeOf(isFolder(profile.root, path) ? `${path.replace(/\/$/, '')}/` : path, profile);
    groups.set(scope, [...(groups.get(scope) ?? []), path]);
  }
  return sortGroups([...groups].map(([scope, list]) => ({ scope, paths: list })), profile.commit.order);
}

function typeFor(profile: Profile, given: string, paths: string[]): string {
  const only = (kind: string) => profile.commit.types.includes(kind);
  if (paths.every((p) => TEST_FILE.test(p)) && only('test')) return 'test';
  if (paths.every((p) => DOC_FILE.test(p)) && only('docs')) return 'docs';
  return given;
}

function messageFor(profile: Profile, message: string, part: Part): string {
  const [header = '', ...body] = clean(message).split('\n');
  const { type = '', bang = '', summary = '' } = HEADER.exec(header)?.groups ?? {};
  const allowed = !profile.commit.scopes.length || profile.commit.scopes.includes(part.scope);
  const scope = allowed ? `(${part.scope})` : '';
  return [`${typeFor(profile, type, part.paths)}${scope}${bang}: ${summary}`, ...body].join('\n');
}

/**
 * Makes the commits of a message for paths of one or more scope groups.
 * One group gives one commit with the message as it is. Several groups give one commit for each group, in the `commit.order` sequence.
 * Each commit takes the scope of its group when the scope list allows it, the type `test` for a group of test files only and `docs` for a group of Markdown files only.
 * Hk checks all messages before it makes the first commit.
 * @param profile - The repo profile.
 * @param message - The commit message of the whole change.
 * @param paths - The paths of the change.
 * @returns One line for each commit.
 */
export function commitGroups(profile: Profile, message: string, paths: string[]): string[] {
  const parts = groupPaths(profile, paths);
  if (parts.length < 2 || !HEADER.test(clean(message).split('\n')[0] ?? '')) return [commit(profile, message, paths)];
  const messages = parts.map((part) => messageFor(profile, message, part));
  const errors = messages.flatMap((m) => validate(m, profile));
  if (errors.length) throw new Error([...new Set(errors)].join('\n'));
  return parts.map((part, i) => commit(profile, messages[i] ?? message, part.paths));
}
