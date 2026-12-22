const NETWORK = /ENOTFOUND|EAI_AGAIN|ECONNRESET|ETIMEDOUT|ECONNREFUSED|socket hang up|can'?t reach the api|fetch failed/i;
const USAGE = /hit your (?:[\w-]+ )?limit|limit\s*[·|]\s*resets|usage limit (?:reached|exceeded)|reached your (?:[\w-]+ )?(?:usage )?limit/i;
const RESETS = /resets?\s+(?:at\s+)?([^·\n]+)/i;

/**
 * Finds a network error in the output of a failed run.
 * @param text - The text of the run.
 * @returns The first line of the text when it holds a network error, else undefined.
 */
export function networkFailure(text: string): string | undefined {
  return NETWORK.test(text) ? (text.split('\n').find((l) => NETWORK.test(l)) ?? text).trim().slice(0, 200) : undefined;
}

/**
 * Tells if a failure is a usage or plan limit of the provider, such as a weekly limit. A plain rate limit is no usage limit.
 * @param text - The text of the run.
 * @returns True for a usage or plan limit.
 */
export const usageLimit = (text: string): boolean => USAGE.test(text);

/**
 * Gives the text of a usage limit for the log: its first line, and the reset time when the text names one.
 * @param text - The text of the run.
 * @returns The first line, and the reset time or undefined.
 */
export function limitSummary(text: string): { line: string; resets?: string } {
  const line = (text.split('\n').find((l) => USAGE.test(l)) ?? text.split('\n')[0] ?? '').trim();
  const resets = RESETS.exec(line)?.[1]?.trim();
  return { line, ...(resets ? { resets } : {}) };
}

/**
 * Gives the waits before each retry of a network failure: 1, 4 and 12 times the base. The base is 15 seconds, or HK_RETRY_DELAY_MS.
 * @param env - The environment.
 * @returns The waits in milliseconds.
 */
export function retryDelays(env: NodeJS.ProcessEnv = process.env): number[] {
  const base = Number(env['HK_RETRY_DELAY_MS'] ?? 15_000);
  return [1, 4, 12].map((n) => (Number.isFinite(base) && base >= 0 ? base : 15_000) * n);
}
