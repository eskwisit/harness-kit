import { closeSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { git, type Proof } from '@eskwisit/core';
import { killProc, listProcs } from './proc-registry.ts';

/** The owner of the gate lock. */
export type LockInfo = { pid: number; role: string; root: string; tree: string; started: number };

/** The saved result of the last gate that passed. */
export type LastGate = { role: string; tree: string; proof: Proof };

const POLL_MS = 500;
const REPORT_MS = Number(process.env.HK_GATE_REPORT_MS) || 15000;

/**
 * Gives the directory where hk keeps the lock, results and jobs of the gate.
 * @param root - The repo root.
 * @returns The absolute path of `<git-common-dir>/hk`.
 */
export function hkDir(root: string): string {
  const dir = join(git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']), 'hk');
  mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Tells if a process is alive.
 * @param pid - The process id.
 * @returns True if the process exists.
 */
export function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch {
    return null;
  }
}

function tryCreate(file: string, info: LockInfo): boolean {
  try {
    const fd = openSync(file, 'wx');
    writeFileSync(fd, JSON.stringify(info));
    closeSync(fd);
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw e;
  }
}

function clearStale(root: string, file: string, owner: number): void {
  for (const p of listProcs(root)) if (p.owner === owner) killProc(root, p.pid);
  rmSync(file, { force: true });
}

/**
 * Tells if a saved gate result answers a new gate.
 * @param last - The saved result.
 * @param role - The role of the new gate.
 * @param tree - The tree hash of the new gate.
 * @returns True if the saved result covers the role and the tree is equal.
 */
export function covers(last: LastGate | null, role: string, tree: string): last is LastGate {
  return Boolean(last && last.proof.ok && last.tree === tree && (last.role === role || last.role === 'all'));
}

const STALE_EXTRA_MS = 600000;

/**
 * Gives the longest time a gate waits for the gate lock.
 * @returns The value of HK_GATE_LOCK_MS, or 20 minutes.
 */
export function lockDeadlineMs(): number {
  return Number(process.env.HK_GATE_LOCK_MS) || 1200000;
}

async function acquire(root: string, file: string, info: LockInfo, log: (line: string) => void): Promise<boolean> {
  const t0 = Date.now();
  const deadline = lockDeadlineMs();
  let reported = t0;
  let waited = false;
  while (!tryCreate(file, info)) {
    const owner = readJson<LockInfo>(file);
    const now = Date.now();
    if (owner && (!alive(owner.pid) || now - owner.started > deadline + STALE_EXTRA_MS)) clearStale(root, file, owner.pid);
    else if (owner) {
      if (now - t0 >= deadline) {
        throw new Error(`gate ${info.role}: lock held by gate ${owner.role} (pid ${owner.pid}, root ${owner.root}, age ${Math.round((now - owner.started) / 1000)}s) for over ${Math.round(deadline / 1000)}s. Run: hk ps`);
      }
      if (!waited) log(`gate ${info.role}: queued behind gate ${owner.role} (pid ${owner.pid}, root ${owner.root})`);
      else if (now - reported >= REPORT_MS) {
        reported = now;
        log(`gate ${info.role}: waiting for gate ${owner.role} (pid ${owner.pid}, ${Math.round((now - t0) / 1000)}s)`);
      }
      waited = true;
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
  return waited;
}

/**
 * Runs a gate while it holds the gate lock of the repo. A gate that waits reuses the result of the previous gate if the role and the tree match.
 * @param root - The repo root.
 * @param role - The role of the gate.
 * @param treeOf - Gives the current tree hash.
 * @param run - Runs the gate.
 * @param log - Prints a line.
 * @returns The proof of the gate.
 */
export async function withGateLock(root: string, role: string, treeOf: () => string, run: () => Promise<Proof>, log: (line: string) => void): Promise<Proof> {
  const dir = hkDir(root);
  const file = join(dir, 'gate.lock');
  const lastFile = join(dir, 'gate-last.json');
  const waited = await acquire(root, file, { pid: process.pid, role, root, tree: '', started: Date.now() }, log);
  const release = (): void => rmSync(file, { force: true });
  const onSignal = (sig: NodeJS.Signals): void => {
    release();
    process.kill(process.pid, sig);
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);
  try {
    const last = readJson<LastGate>(lastFile);
    const tree = treeOf();
    if (waited && covers(last, role, tree)) {
      log(`gate ${role}: reused result of gate ${last.role} for same tree`);
      return last.proof;
    }
    const proof = await run();
    if (proof.ok) writeFileSync(lastFile, JSON.stringify({ role, tree: proof.tree, proof } satisfies LastGate));
    return proof;
  } finally {
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
    release();
  }
}
