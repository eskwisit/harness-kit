import { createRequire } from 'node:module';
import { join } from 'node:path';
import { missingCommandMessage, missingPackage } from './missing-package.ts';
import { addCommand } from './package-manager.ts';

/** The harness package that gives each command that is not built into hk. */
export const KNOWN_COMMANDS: Record<string, string> = {
  gate: '@eskwisit/gate',
  ste: '@eskwisit/gate',
  hook: '@eskwisit/gate',
  approve: '@eskwisit/gate',
  commit: '@eskwisit/commit',
  ticket: '@eskwisit/kingpin',
  brief: '@eskwisit/kingpin',
  plan: '@eskwisit/kingpin',
  run: '@eskwisit/kingpin',
  bus: '@eskwisit/kingpin',
  session: '@eskwisit/kingpin',
  notes: '@eskwisit/notes',
  skills: '@eskwisit/skills',
};

const requireFrom = createRequire(import.meta.url);

type Resolved = { path: string } | { error: unknown };

function resolveFrom(root: string, spec: string): Resolved {
  try {
    return { path: createRequire(join(root, 'package.json')).resolve(spec) };
  } catch (error) {
    return { error };
  }
}

function loadReason(path: string): string | null {
  try {
    const mod = requireFrom(path) as { plugin?: unknown };
    return mod.plugin ? null : 'it has no plugin export';
  } catch (e) {
    const dep = missingPackage(e);
    return dep ? `missing dependency ${dep}` : ((e as Error).message?.split('\n')[0] ?? String(e));
  }
}

/**
 * Makes the line for a known command that no loaded plugin gives. The install line is only for a package that cannot be resolved from the repo.
 * A package that is installed but did not load gives the reason, and the add command when a dependency is missing.
 * @param command - The command name.
 * @param name - The package that gives the command.
 * @param root - The repo root, where the package is installed.
 * @returns The line for the user.
 */
export function unavailableCommandMessage(command: string, name: string, root: string): string {
  const found = resolveFrom(root, `${name}/plugin`);
  if ('error' in found && (found.error as { code?: string }).code !== 'ERR_PACKAGE_PATH_NOT_EXPORTED') return missingCommandMessage(command, name, root);
  const reason = 'path' in found ? (loadReason(found.path) ?? `it does not give the command ${command}`) : 'it has no plugin export';
  const dep = /^missing dependency (.+)$/.exec(reason)?.[1];
  return `hk ${command} comes from ${name}, which did not load: ${reason}${dep ? `. Run: ${addCommand(root, dep)}` : ''}`;
}
