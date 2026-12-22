import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { alive, hkDir } from './hk-dir.ts';

const POLL_MS = 500;

/** The exit code of `hk <command> --wait` while the job still runs. */
export const STILL_RUNNING = 75;

const waitMs = (): number => Number(process.env.HK_GATE_WAIT_MS) || Number(process.env.HK_JOB_WAIT_MS) || 40000;

const jobsDir = (root: string): string => {
  const dir = join(hkDir(root), 'jobs');
  mkdirSync(dir, { recursive: true });
  return dir;
};

/**
 * Starts `hk <command> <args>` as a detached job.
 * @param root - The repo root.
 * @param command - The hk command, for example `gate` or `run`.
 * @param args - The arguments of the command, without `--background`.
 * @returns The job id.
 */
export function startJob(root: string, command: string, args: string[]): string {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const dir = jobsDir(root);
  const log = openSync(join(dir, `${id}.log`), 'a');
  const script = 'const{spawnSync:s}=require("node:child_process");const r=s(process.argv[1],process.argv.slice(3),{stdio:"inherit",cwd:process.argv[2]});require("node:fs").writeFileSync(process.env.HK_JOB_EXIT,String(r.status??1));';
  const child = spawn(process.execPath, ['-e', script, process.execPath, root, ...process.execArgv, process.argv[1]!, command, ...args], { cwd: root, detached: true, stdio: ['ignore', log, log], env: { ...process.env, HK_JOB_EXIT: join(dir, `${id}.exit`) } });
  if (child.pid) writeFileSync(join(dir, `${id}.pid`), String(child.pid));
  child.unref();
  closeSync(log);
  return id;
}

/**
 * Tells if a job still runs: it has a log, no exit file and a live process.
 * @param root - The repo root.
 * @param id - The job id.
 * @returns True while the job runs.
 */
export function jobRunning(root: string, id: string): boolean {
  const dir = jobsDir(root);
  if (!existsSync(join(dir, `${id}.log`)) || existsSync(join(dir, `${id}.exit`))) return false;
  const pidFile = join(dir, `${id}.pid`);
  return !existsSync(pidFile) || alive(Number(readFileSync(pidFile, 'utf8')));
}

/**
 * Waits for a job for at most 40 seconds, or the time in HK_GATE_WAIT_MS or HK_JOB_WAIT_MS.
 * @param root - The repo root.
 * @param command - The hk command of the job, for the messages.
 * @param id - The job id.
 * @param cli - The hk command, for the message.
 * @param out - Prints a line.
 * @returns The exit code of the job, or 75 if the job still runs.
 */
export async function waitJob(root: string, command: string, id: string, cli: string, out: (line: string) => void): Promise<number> {
  const dir = jobsDir(root);
  const logFile = join(dir, `${id}.log`);
  const exitFile = join(dir, `${id}.exit`);
  if (!existsSync(logFile)) {
    out(`${command} job ${id} does not exist`);
    return 2;
  }
  const t0 = Date.now();
  const limit = waitMs();
  const offsetFile = join(dir, `${id}.offset`);
  const offset = existsSync(offsetFile) ? Number(readFileSync(offsetFile, 'utf8')) : 0;
  const pidFile = join(dir, `${id}.pid`);
  const pid = existsSync(pidFile) ? Number(readFileSync(pidFile, 'utf8')) : 0;
  const dead = (): boolean => pid > 0 && !existsSync(exitFile) && !alive(pid);
  while (!existsSync(exitFile) && !dead() && Date.now() - t0 < limit) await new Promise((r) => setTimeout(r, POLL_MS));
  const done = existsSync(exitFile);
  const size = statSync(logFile).size;
  const text = readFileSync(logFile).subarray(offset, size).toString('utf8').trimEnd();
  writeFileSync(offsetFile, String(size));
  if (text) out(text);
  if (!done && dead()) {
    out(`${command} job ${id} stopped without result (pid ${pid})`);
    return 1;
  }
  if (!done) {
    out(`${command} job ${id} still running (${Math.round((Date.now() - t0) / 1000)}s). Run again: ${cli} ${command} --wait ${id}`);
    return STILL_RUNNING;
  }
  const code = Number(readFileSync(exitFile, 'utf8')) || 0;
  if (!text) out(`${command} job ${id} ended with exit ${code}`);
  return code;
}
