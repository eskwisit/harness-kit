import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Checks a commit message with the commitlint of the repo.
 * @param root - The repo root.
 * @param message - The commit message.
 * @returns The commitlint errors, or an empty list.
 */
export function commitlint(root: string, message: string): string[] {
  const bin = join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'commitlint.cmd' : 'commitlint');
  if (!existsSync(bin)) return ['the repo has a commitlint config, but @commitlint/cli is not installed. Install it in the repo.'];
  try {
    execFileSync(bin, ['--cwd', root], { cwd: root, input: message, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
    return [];
  } catch (e) {
    const { stdout = '', stderr = '' } = e as { stdout?: string; stderr?: string };
    const lines = `${stdout}\n${stderr}`.split('\n').map((l) => l.trim()).filter((l) => /^[✖⚠]|^error|^Error/.test(l) && !/found \d+ problems/.test(l));
    return lines.length ? lines.map((l) => `commitlint ${l}`) : [`commitlint failed: ${(stdout || stderr).trim()}`];
  }
}
