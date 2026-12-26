import { createRequire } from 'node:module';

const local = createRequire(import.meta.url);

/**
 * Loads the TypeScript compiler when a check first needs it, so a command that parses no code does not wait for it.
 * @returns The TypeScript module. Node keeps it after the first load.
 */
export function loadTypescript(): typeof import('typescript') {
  return local('typescript') as typeof import('typescript');
}
