import { launch, type Run } from './host.ts';
import { networkFailure, retryDelays } from './transient-failure.ts';

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done, { once: true });
  });

/**
 * Runs the agent CLI. When it fails with a network error, it waits and runs the same command again, once for each wait.
 * @param cmd - The command and its arguments.
 * @param cwd - The work folder.
 * @param env - The environment.
 * @param timeoutMs - The time limit of each run.
 * @param signal - Stops the waits and the runs.
 * @param onRetry - Receives the retry number and the reason before the wait.
 * @param delays - The waits in milliseconds. It defaults to {@link retryDelays}.
 * @returns The last run, with the cost of all runs.
 */
export async function launchRetrying(cmd: string[], cwd: string, env: NodeJS.ProcessEnv, timeoutMs: number, signal?: AbortSignal, onRetry: (n: number, reason: string) => void = () => {}, delays: number[] = retryDelays()): Promise<Run> {
  let cost = 0;
  for (let n = 0; ; n++) {
    const run = await launch(cmd, cwd, env, timeoutMs, signal);
    cost += run.cost ?? 0;
    const reason = run.code !== 0 && run.code !== 127 ? networkFailure(run.text) : undefined;
    if (!reason || signal?.aborted || n >= delays.length) return { ...run, ...(cost ? { cost } : {}) };
    onRetry(n + 1, reason);
    await sleep(delays[n]!, signal);
    if (signal?.aborted) return { ...run, ...(cost ? { cost } : {}) };
  }
}
