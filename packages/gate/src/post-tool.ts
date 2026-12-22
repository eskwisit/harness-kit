import { existsSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import type { Profile } from '@eskwisit/core';
import type { HookInput } from './claude-hook.ts';
import type { HookState } from './hook-state.ts';
import { filePaths, relPath } from './paths.ts';
import { READ_TOOLS } from './tool-sets.ts';

function toolPaths(root: string, input: HookInput): string[] {
  if (input.tool_name !== 'Bash') return READ_TOOLS.has(input.tool_name ?? '') ? filePaths(input.tool_input) : [];
  const words = String(input.tool_input?.['command'] ?? '').split(/[\s;|&<>()'"`=]+/);
  return words.filter((w) => /[\w.-]/.test(w) && !w.startsWith('-') && existsSync(isAbsolute(w) ? w : join(root, w)));
}

/**
 * Gives the gotchas of the folders of the files that the agent reads or changes, one time for each folder in a session. A line that the session printed before is not printed again.
 * For a Bash call, the files are the words of the command that are files of the repo.
 * @param profile - The repo profile.
 * @param input - The hook input.
 * @param state - The session state. The new folders are added to it.
 * @param gotchas - Gives the context lines of the plugins for some paths.
 * @returns The context text, or null when there is no new gotcha.
 */
export function postTool(profile: Profile, input: HookInput, state: HookState, gotchas: (paths: string[]) => string[]): string | null {
  const rels = toolPaths(profile.root, input).flatMap((p) => relPath(profile.root, p) ?? []);
  const fresh = rels.filter((r, i) => !state.folders.includes(dirname(r)) && rels.findIndex((o) => dirname(o) === dirname(r)) === i);
  if (!fresh.length) return null;
  state.folders.push(...fresh.map((r) => dirname(r)));
  const printed = (state.lines ??= []);
  const heads: string[] = [];
  const out: string[] = [];
  for (const r of fresh) {
    const added = [...new Set(gotchas([r]))].filter((l) => !printed.includes(l));
    if (!added.length) continue;
    printed.push(...added);
    heads.push(dirname(r));
    out.push(...added);
  }
  return out.length ? `Gotchas for ${heads.join(', ')}:\n${out.join('\n')}` : null;
}
