import { execFile } from 'node:child_process';
import { join } from 'node:path';
import type { Proof } from '@eskwisit/core';

/**
 * Runs `hk gate --json` in a folder and reads the proof. The gate harness must be installed.
 * @param bin - The folder of the hk shim.
 * @param cwd - The folder in which the gate runs.
 * @param args - The gate arguments, after `gate`.
 * @param env - The environment of the gate process.
 * @returns The proof that the gate wrote.
 * @throws When the gate writes no proof, for example when @eskwisit/gate is not installed.
 */
export function proveWithGate(bin: string, cwd: string, args: string[], env: NodeJS.ProcessEnv = process.env): Promise<Proof> {
  return new Promise((resolve, reject) => {
    execFile(join(bin, 'hk'), ['gate', ...args, '--json'], { cwd, env, maxBuffer: 256 * 1024 * 1024 }, (_error, stdout, stderr) => {
      const last = stdout.trim().split('\n').at(-1) ?? '';
      try {
        resolve(JSON.parse(last) as Proof);
      } catch {
        reject(new Error(`hk gate wrote no proof. Install @eskwisit/gate.\n${stderr || stdout}`.trim()));
      }
    });
  });
}
