import { existsSync, globSync, lstatSync, mkdirSync, readdirSync, realpathSync, symlinkSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

const PATTERNS = ['node_modules', '*/node_modules', '*/*/node_modules', '*/*/*/node_modules'];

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
 * @returns Nothing.
 */
export function linkModules(root: string, dir: string): void {
  const found = globSync(PATTERNS, { cwd: root }).filter((p) => p.split('node_modules').length === 2);
  for (const rel of found) {
    if (!existsSync(dirname(join(dir, rel))) || existsSync(join(dir, rel))) continue;
    mirror(root, dir, rel, true);
  }
}

function mirror(root: string, dir: string, rel: string, scopes: boolean): void {
  mkdirSync(join(dir, rel), { recursive: true });
  for (const name of readdirSync(join(root, rel))) {
    const from = join(root, rel, name);
    const stat = lstatSync(from);
    if (scopes && name.startsWith('@') && stat.isDirectory()) {
      mirror(root, dir, join(rel, name), false);
      continue;
    }
    const top = realpathSync(root);
    const real = stat.isSymbolicLink() && existsSync(from) ? realpathSync(from) : from;
    symlinkSync(stat.isSymbolicLink() && isWorkspaceLink(top, real) ? join(dir, relative(top, real)) : from, join(dir, rel, name));
  }
}
