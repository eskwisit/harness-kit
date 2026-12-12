import { execSync } from 'node:child_process';
import { dirname } from 'node:path';
import { findSkills } from './discover.ts';
import { readHarness } from './harness-file.ts';
import type { SkillHarness } from './types.ts';

/**
 * Finds the harness of a skill by its name or its folder name.
 * @param root - The repo root.
 * @param name - The skill name.
 * @returns The harness, or undefined.
 */
export function findHarness(root: string, name: string): SkillHarness | undefined {
  for (const file of findSkills(root)) {
    const h = readHarness(root, file);
    if (h && typeof h !== 'string' && (h.name === name || dirname(file).endsWith(`/${name}`))) return h;
  }
  return undefined;
}

/**
 * Runs the steps of a harness in order. Stops at the first step that fails.
 * @param root - The repo root, where each command runs.
 * @param harness - The harness.
 * @param options - With `dryRun`, the commands are printed and not run. `out` receives each line.
 * @returns 0, or the exit code of the first failed step.
 */
export function runSteps(root: string, harness: SkillHarness, options: { dryRun?: boolean; out: (line: string) => void }): number {
  const total = harness.steps.length;
  for (const [i, step] of harness.steps.entries()) {
    options.out(`step ${i + 1}/${total}: ${step.name}`);
    if (options.dryRun) {
      options.out(step.cmd);
      continue;
    }
    try {
      execSync(step.cmd, { cwd: root, stdio: 'inherit' });
    } catch (e) {
      return (e as { status?: number | null }).status || 1;
    }
  }
  return 0;
}
