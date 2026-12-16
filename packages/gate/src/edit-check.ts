import { resolveBase, type Profile } from '@eskwisit/core';
import { checkGate, type GateOptions } from './gate.ts';

type Checks = GateOptions['checks'];

const EDIT_HEAD = 'The hk checks found problems in the files that you changed. Correct them now, before you stop:';

/**
 * Runs the hk checks without the commands on the changes of the repo.
 * @param profile - The repo profile.
 * @param checks - The checks of the plugins.
 * @param allow - The protected files that the checks accept.
 * @param files - When given, only these changed files are checked.
 * @returns The findings of the first failed step as text, empty when clean.
 */
export function checkFindings(profile: Profile, checks: Checks, allow: string[], files?: string[]): string {
  const proof = checkGate(profile, { role: 'all', base: resolveBase(profile.root, profile.base), commands: false, checks, allow, files });
  return proof.steps.find((s) => !s.ok)?.out ?? '';
}

/**
 * Gives the findings of the hk checks for the files that one tool call changed, so that the agent corrects them in the turn and not at the stop.
 * @param profile - The repo profile.
 * @param rels - The repo paths of the changed files.
 * @param checks - The checks of the plugins.
 * @param allow - The protected files that the checks accept.
 * @returns The context text, or null when these files have no finding.
 */
export function editFindings(profile: Profile, rels: string[], checks: Checks, allow: string[]): string | null {
  if (!rels.length) return null;
  const lines = checkFindings(profile, checks, allow, rels).split('\n').filter((l) => rels.some((r) => l.startsWith(`${r}:`) || l.startsWith(`${r} `)));
  return lines.length ? `${EDIT_HEAD}\n${lines.join('\n')}` : null;
}
