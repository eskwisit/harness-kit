import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { git } from '@eskwisit/core';

/** Finds a Bash command that accepts the change to a protected file. */
export const APPROVE_COMMAND = /\bhk\s+approve\b/;

const DELETED = 'deleted';

/**
 * Gives the grant key of one shell command.
 * @param cmd - The shell command.
 * @returns The key in the grant file.
 */
export const commandKey = (cmd: string): string => `$ ${cmd.trim()}`;

const hkFile = (root: string, name: string) => join(git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']), 'hk', name);

const hash = (root: string, rel: string) => {
  const file = join(root, rel);
  return existsSync(file) ? createHash('sha256').update(readFileSync(file)).digest('hex') : DELETED;
};

const read = (file: string): Record<string, string> =>
  existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>) : {};

const write = (file: string, value: Record<string, string>) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
};

/**
 * Records that the user accepts the current content of some protected files. A later change to a file cancels its approval.
 * @param root - The repo root.
 * @param rels - The paths, relative to the repo root.
 */
export function approve(root: string, rels: string[]): void {
  if (!rels.length) return;
  const file = hkFile(root, 'approved.json');
  write(file, { ...read(file), ...Object.fromEntries(rels.map((r) => [r, hash(root, r)])) });
}

/**
 * Gives the files that the user accepts with their current content.
 * @param root - The repo root, or the root of a worktree of the repo.
 * @returns The paths, relative to the root.
 */
export function approvedPaths(root: string): string[] {
  return Object.entries(read(hkFile(root, 'approved.json')))
    .filter(([rel, sum]) => hash(root, rel) === sum)
    .map(([rel]) => rel);
}

/**
 * Records that the user accepts one more change to some protected files, for agents that cannot ask before a tool call.
 * @param root - The repo root.
 * @param rels - The paths, relative to the repo root.
 */
export function grant(root: string, rels: string[]): void {
  if (!rels.length) return;
  const file = hkFile(root, 'granted.json');
  write(file, { ...read(file), ...Object.fromEntries(rels.map((r) => [r, hash(root, r)])) });
}

/**
 * Uses the grants of some protected files. A grant is valid only while the file has the content that it had at the grant.
 * @param root - The repo root.
 * @param rels - The paths, relative to the repo root.
 * @returns True when each path has a valid grant. Then the grants are removed.
 */
export function takeGrants(root: string, rels: string[]): boolean {
  const file = hkFile(root, 'granted.json');
  const all = read(file);
  if (!rels.every((r) => all[r] === hash(root, r))) return false;
  write(file, Object.fromEntries(Object.entries(all).filter(([r]) => !rels.includes(r))));
  return true;
}
