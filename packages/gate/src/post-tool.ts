import { existsSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import type { Profile } from '@eskwisit/core';
import type { HookInput } from './claude-hook.ts';
import { claimGotcha } from './gotcha-seen.ts';
import type { HookState } from './hook-state.ts';
import { filePaths, relPath } from './paths.ts';
import { READ_TOOLS } from './tool-sets.ts';
import { recordWork } from './write-ledger.ts';

function toolPaths(root: string, input: HookInput): string[] {
  if (input.tool_name !== 'Bash') return READ_TOOLS.has(input.tool_name ?? '') ? filePaths(input.tool_input) : [];
  const words = String(input.tool_input?.['command'] ?? '').split(/[\s;|&<>()'"`=]+/);
  return words.filter((w) => /[\w.-]/.test(w) && !w.startsWith('-') && existsSync(isAbsolute(w) ? w : join(root, w)));
}

/**
 * Records the work of the agent in the write ledger, and gives the gotchas of the folders of the files that the agent reads or changes.
 * Each agent of a session gets a gotcha one time: again when its text changes, after a context compaction, or after 2 hours when the host does not tell hk about a compaction.
 * For a Bash call, the files are the words of the command that are files of the repo.
 * @param profile - The repo profile.
 * @param input - The hook input.
 * @param _state - The session state. The gotchas shown are not in it, because all the agents of a session share it.
 * @param gotchas - Gives the context lines of the plugins for some paths.
 * @returns The context text, or null when there is no new gotcha.
 */
export function postTool(profile: Profile, input: HookInput, _state: HookState, gotchas: (paths: string[]) => string[]): string | null {
  recordWork(profile.root, input);
  const rels = toolPaths(profile.root, input).flatMap((p) => relPath(profile.root, p) ?? []);
  const folders = rels.filter((r, i) => rels.findIndex((o) => dirname(o) === dirname(r)) === i);
  const printed = new Set<string>();
  const heads: string[] = [];
  for (const r of folders) {
    const added = [...new Set(gotchas([r]))].filter((l) => !printed.has(l) && claimGotcha(input, l));
    if (added.length) heads.push(dirname(r));
    added.forEach((l) => printed.add(l));
  }
  return printed.size ? `Gotchas for ${heads.join(', ')}:\n${[...printed].join('\n')}` : null;
}
