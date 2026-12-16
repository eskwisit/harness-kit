const parts = (version: string): number[] => {
  const nums = version.trim().replace(/^v/, '').split(/[-+]/)[0]!.split('.').map((n) => Number.parseInt(n, 10) || 0);
  return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0];
};

/**
 * Compares two versions of the form major[.minor[.patch]]. Missing parts count as 0 and a prerelease suffix is ignored.
 * @param a - The first version.
 * @param b - The second version.
 * @returns A negative number when a is lower, 0 when equal, a positive number when a is higher.
 */
export function compareVersions(a: string, b: string): number {
  const [x, y] = [parts(a), parts(b)];
  return x.map((n, i) => n - y[i]!).find((d) => d !== 0) ?? 0;
}

/**
 * Tells if a version is at least `since` and lower than `until`.
 * @param version - The version to test.
 * @param since - The lowest version, inclusive. Without it, no lower bound.
 * @param until - The first version that is out, exclusive. Without it, no upper bound.
 * @returns True when the version is in the range.
 */
export function inRange(version: string, since?: string, until?: string): boolean {
  return (!since || compareVersions(version, since) >= 0) && (!until || compareVersions(version, until) < 0);
}
