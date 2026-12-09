const parts = (v: string) => v.split('-')[0]?.split('.').map(Number) ?? [];

/**
 * Compares two semver versions without the pre-release part.
 * @param a - The first version.
 * @param b - The second version.
 * @returns A negative number when a is lower, 0 when equal, a positive number when a is higher.
 */
export function compareVersions(a: string, b: string): number {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
}

/**
 * Finds the problem of a fixed release: all packages get one version, which must be above each version on disk.
 * @param disk - The versions of the packages on disk.
 * @param bump - The bump of the release: a semver keyword, an exact version or nothing.
 * @returns The problem as text, or null when the release can start.
 */
export function fixedVersion(disk: string[], bump?: string): string | null {
  const top = [...disk].sort(compareVersions).at(-1) ?? '0.0.0';
  const exact = bump && /^\d+\.\d+\.\d+/.test(bump);
  if (exact && compareVersions(bump, top) <= 0) return `the version ${bump} must be above ${top}`;
  if (new Set(disk).size > 1 && !exact) return `the packages have different versions. Run: pnpm release --bump <version above ${top}>`;
  return null;
}
