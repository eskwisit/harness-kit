import { existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Tells if mumble gives the voice of the agents in a repo: the repo has the `@eskwisit/mumble` package.
 * @param root - The repo root.
 * @returns True when the repo has mumble.
 */
export function hasMumble(root: string): boolean {
  return existsSync(join(root, 'node_modules', '@eskwisit', 'mumble', 'package.json'));
}
