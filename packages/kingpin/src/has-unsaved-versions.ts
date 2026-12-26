import { git, gitRaw, writeTree } from '@eskwisit/core';

const CHUNK = 500;

function newBlobs(root: string, from: string, to: string): Map<string, string> {
  const parts = gitRaw(root, ['diff-tree', '-r', '-z', '--no-renames', '--diff-filter=d', from, to]).split('\0');
  const out = new Map<string, string>();
  for (let i = 0; i + 1 < parts.length; i += 2) out.set(parts[i + 1]!, parts[i]!.split(' ')[3]!);
  return out;
}

function inHistory(root: string, paths: string[]): Set<string> {
  const text = gitRaw(root, ['--literal-pathspecs', 'log', 'HEAD', '--branches', '--remotes', '--tags', '--no-renames', '--raw', '--no-abbrev', '--format=', '--', ...paths]);
  return new Set(text.split('\n').filter((l) => l.startsWith(':')).map((l) => l.split(' ')[3]!));
}

/**
 * Tells if a session checkout can hold the only copy of a file version: a file of its base tree differs from its commit, and neither the main checkout nor a branch, remote branch or tag has that version.
 * @param root The main checkout.
 * @param dir The session checkout.
 * @param base The base tree of the session.
 * @returns True when such a version exists.
 */
export function hasUnsavedVersions(root: string, dir: string, base: string): boolean {
  const own = newBlobs(root, git(dir, ['rev-parse', 'HEAD^{tree}']), base);
  if (!own.size) return false;
  const paths = [...newBlobs(root, writeTree(root), base).keys()].filter((p) => own.has(p));
  for (let i = 0; i < paths.length; i += CHUNK) {
    const chunk = paths.slice(i, i + CHUNK);
    const saved = inHistory(root, chunk);
    if (chunk.some((p) => !saved.has(own.get(p)!))) return true;
  }
  return false;
}
