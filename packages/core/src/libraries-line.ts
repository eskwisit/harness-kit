import { detectTools } from './detect-tools.ts';

/**
 * Lists the direct dependencies of a repo for the context header.
 * @param root - The repo root.
 * @returns One line `Libraries: a, b, c` with the sorted names without `@types/` packages. Empty when the repo has no dependency.
 */
export function librariesLine(root: string): string {
  const names = [...detectTools(root).deps].filter((d) => !d.startsWith('@types/')).sort();
  return names.length ? `Libraries: ${names.join(', ')}` : '';
}
