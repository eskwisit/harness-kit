import type { Run } from './host.ts';
import { launchRetrying } from './launch-retrying.ts';
import { usageLimit } from './transient-failure.ts';

const LIMIT = /rate.?limit|too many requests|\b429\b|\b529\b|\b503\b|overloaded|quota|capacity|unavailable/i;

/**
 * Tells if a run failed because of its model: an error of the model, a rate limit or an overloaded provider.
 * @param run - The result of the agent CLI.
 * @returns True when an other model can do the same work.
 */
export function modelFailed(run: Run): boolean {
  return run.code !== 0 && run.code !== 127 && (run.modelError === true || LIMIT.test(run.text) || usageLimit(run.text));
}

/** The result of a run with fallback models: the run, and the model that made it. */
export type FallbackRun = Run & { model?: string };

/**
 * Runs the agent CLI with the first model. When the model fails, runs it again with the next model, until one model works or no model is left.
 * @param models - The models, best first. An empty list runs the CLI one time with its default model.
 * @param command - Makes the command for one model.
 * @param cwd - The work folder.
 * @param env - The environment.
 * @param timeoutMs - The time limit of each run.
 * @param onFallback - Receives the failed model, the next model and the failure.
 * @param signal - Stops the run. A stopped run tries no next model.
 * @param onRetry - Receives the retry number and the reason when a network error makes the same model run again.
 * @returns The last run, with its model.
 */
export async function launchWithFallback(
  models: string[],
  command: (model: string | undefined) => string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  timeoutMs: number,
  onFallback: (failed: string, next: string, reason: string) => void = () => {},
  signal?: AbortSignal,
  onRetry?: (n: number, reason: string) => void,
): Promise<FallbackRun> {
  const list = models.length ? models : [undefined];
  let cost = 0;
  for (const [i, model] of list.entries()) {
    const run = await launchRetrying(command(model), cwd, env, timeoutMs, signal, onRetry);
    cost += run.cost ?? 0;
    const next = list[i + 1];
    if (!next || !model || signal?.aborted || !modelFailed(run)) return { ...run, cost, ...(model ? { model } : {}) };
    onFallback(model, next, run.text.split('\n')[0] ?? '');
  }
  return { code: 1, text: 'no model' };
}
