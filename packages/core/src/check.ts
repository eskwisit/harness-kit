import type { Snapshot } from './git.ts';
import type { Profile } from './profile.ts';

/** One problem that a check found in one file. */
export type Finding = { check: string; file: string; line?: number; message: string };

/** The values that each check gets: the profile, the changes and file access. */
export type CheckInput = {
  profile: Profile;
  snap: Snapshot;
  read: (path: string) => string;
  list: (dir: string) => string[];
  role?: string;
  allow?: string[];
};

/** Finds the problems in the changes of a snapshot. */
export type Check = (input: CheckInput) => Finding[];

/** One step of a gate run: the checks or one command. */
export type Step = { name: string; cmd?: string; ok: boolean; ms: number; out: string };

/** The result of a gate run, as `hk gate --json` writes it. `fast` is set when the gate skipped test and build. */
export type Proof = { role: string; base: string; tree: string; ok: boolean; steps: Step[]; at: string; fast?: true };

/**
 * Makes one finding.
 * @param check - The name of the check.
 * @param file - The file with the problem.
 * @param message - What is wrong.
 * @param line - The line with the problem, if known.
 * @returns The finding.
 */
export const finding = (check: string, file: string, message: string, line?: number): Finding =>
  line === undefined ? { check, file, message } : { check, file, line, message };

/**
 * Gives the changes that are not deletions.
 * @param input - The check input.
 * @returns The added and changed files.
 */
export const live = (input: CheckInput) => input.snap.changes.filter((c) => c.status !== 'D');
