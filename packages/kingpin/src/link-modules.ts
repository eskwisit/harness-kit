import { existsSync, globSync, lstatSync, mkdirSync, readdirSync, realpathSync, symlinkSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { installCommand } from '@eskwisit/core';

const PATTERNS = ['node_modules', '*/node_modules', '*/*/node_modules', '*/*/*/node_modules'];

const isPnp = (root: string): boolean => existsSync(join(root, '.pnp.cjs')) || existsSync(join(root, '.pnp.loader.mjs'));

const isWorkspaceLink = (root: string, real: string): boolean => {
  const rel = relative(root, real);
  return !rel.startsWith('..') && !rel.split(sep).includes('node_modules');
};

/**
 * Mirrors each node_modules folder of the main checkout into a worktree without an install.
 * Third-party entries link to the main checkout. Workspace package links point into the worktree,
 * so a ticket that changes one package sees that change from the other packages.
 * @param root The main checkout.
 * @param dir The worktree.
 * @returns Warnings: the main checkout has no node_modules, or an entry is a dangling link that was skipped.
 */
export function linkModules(root: string, dir: string): string[] {
  const warnings: string[] = [];
  const found = globSync(PATTERNS, { cwd: root }).filter((p) => p.split('node_modules').length === 2);
  for (const rel of found) {
    if (!existsSync(dirname(join(dir, rel))) || existsSync(join(dir, rel))) continue;
    mirror(root, dir, rel, true, warnings);
  }
  if (!found.length && !isPnp(root)) warnings.push(`main checkout has no node_modules: run ${installCommand(root)} in ${root}`);
  return warnings;
}

function mirror(root: string, dir: string, rel: string, scopes: boolean, warnings: string[]): void {
  mkdirSync(join(dir, rel), { recursive: true });
  for (const name of readdirSync(join(root, rel))) {
    const from = join(root, rel, name);
    const stat = lstatSync(from);
    if (scopes && name.startsWith('@') && stat.isDirectory()) {
      mirror(root, dir, join(rel, name), false, warnings);
      continue;
    }
    if (stat.isSymbolicLink() && !existsSync(from)) {
      warnings.push(`skipped dangling link ${join(rel, name)} in ${root}`);
      continue;
    }
    const top = realpathSync(root);
    const real = stat.isSymbolicLink() ? realpathSync(from) : from;
    symlinkSync(stat.isSymbolicLink() && isWorkspaceLink(top, real) ? join(dir, relative(top, real)) : from, join(dir, rel, name));
  }
}
