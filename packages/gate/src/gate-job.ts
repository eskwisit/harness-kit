import { STILL_RUNNING, startJob as startCoreJob, waitJob as waitCoreJob } from '@eskwisit/core';

export { STILL_RUNNING };

/**
 * Starts `hk gate <role>` as a detached job.
 * @param root - The repo root.
 * @param args - The arguments of the gate, without `--background`.
 * @returns The job id.
 */
export function startJob(root: string, args: string[]): string {
  return startCoreJob(root, 'gate', args);
}

/**
 * Waits for a gate job for at most 40 seconds.
 * @param root - The repo root.
 * @param id - The job id.
 * @param cli - The hk command, for the message.
 * @param out - Prints a line.
 * @returns The exit code of the job, or 75 if the job still runs.
 */
export function waitJob(root: string, id: string, cli: string, out: (line: string) => void): Promise<number> {
  return waitCoreJob(root, 'gate', id, cli, out);
}
