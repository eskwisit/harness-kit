import { basename } from 'node:path';

/**
 * Gives the jj workspace name of a worktree folder.
 * @param dir The folder of the worktree.
 * @returns The name.
 */
export const workspaceName = (dir: string): string => `hk-${basename(dir)}`;
