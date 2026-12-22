import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hkDir, jobRunning, startJob, waitJob } from '@eskwisit/core';
import { lockHolder } from './run-lock.ts';

const jobFile = (root: string): string => join(hkDir(root), 'run-job');

/**
 * Gives the id of the current or last run job of the repo.
 * @param root - The repo root.
 * @returns The job id, or undefined when no run job started.
 */
export function currentRunJob(root: string): string | undefined {
  const file = jobFile(root);
  return existsSync(file) ? readFileSync(file, 'utf8').trim() || undefined : undefined;
}

/**
 * Starts `hk run` as a detached job, unless a run is already active for the repo.
 * @param root - The repo root.
 * @param args - The flags of `hk run`, without `--background`.
 * @param cli - The hk command, for the message.
 * @param out - Prints a line.
 * @returns The exit code: always 0.
 */
export function startRunJob(root: string, args: string[], cli: string, out: (line: string) => void): number {
  const known = currentRunJob(root);
  if (known && jobRunning(root, known)) {
    out(`run job ${known} is already running. Wait with: ${cli} run --wait ${known}`);
    return 0;
  }
  const owner = lockHolder(root);
  if (owner) {
    out(`A run is already active (pid ${owner}) and it has no job id. Do not start a second run. Wait until it ends.`);
    return 0;
  }
  const id = startJob(root, 'run', args);
  writeFileSync(jobFile(root), id);
  out(`run job ${id} started. Wait with: ${cli} run --wait ${id}`);
  return 0;
}

/**
 * Waits for a run job for at most 40 seconds.
 * @param root - The repo root.
 * @param id - The job id. An empty id means the current or last run job.
 * @param cli - The hk command, for the message.
 * @param out - Prints a line.
 * @returns The exit code of the run, or 75 if it still runs.
 */
export function waitRunJob(root: string, id: string, cli: string, out: (line: string) => void): Promise<number> | number {
  const target = id || currentRunJob(root);
  if (!target) {
    out(`No run job exists. Start one with: ${cli} run --background`);
    return 2;
  }
  return waitJob(root, 'run', target, cli, out);
}
