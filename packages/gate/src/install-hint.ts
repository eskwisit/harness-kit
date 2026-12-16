import { installCommand } from '@eskwisit/core';

/**
 * Gives the warning for an agent when the hk program of the project is missing.
 * @param root - The project folder.
 * @returns The text.
 */
export const missingWarning = (root: string): string =>
  `hk is not installed in this repo: node_modules/.bin/hk is missing. The hk rules, guard and checks are off. Run: ${installCommand(root)}, then restart the session.`;

/**
 * Gives the warning for an agent when `hk hook` fails.
 * @param root - The project folder.
 * @param detail - The first line of the error output, or the reason.
 * @returns The text.
 */
export const failureWarning = (root: string, detail: string): string =>
  `hk hook failed: ${detail.slice(0, 200)}. The hk rules, guard and checks did not run. Run: ${installCommand(root)}, then restart the session.`;
