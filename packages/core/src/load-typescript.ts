import { createRequire } from 'node:module';

/** The TypeScript compiler module. */
export type TypeScript = typeof import('typescript');

const local = createRequire(import.meta.url);
let loaded: TypeScript | null = null;

/**
 * Loads the TypeScript compiler when a command first needs it. Commands that do not need it work when it is not installed.
 * @param load - Loads the module in place of the default, which requires `typescript` and keeps it.
 * @returns The TypeScript module.
 */
export function loadTypescript(load?: () => TypeScript): TypeScript {
  if (load) return load();
  loaded ??= local('typescript') as TypeScript;
  return loaded;
}
