import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hkDir } from './store.ts';

/** Options of `acquireLandLock`. */
export type LandLockOptions = { timeoutMs?: number; pollMs?: number; staleMs?: number; pid?: number };

const held = new Map<string, number>();

/** Path of the repo-wide land lock file. */
export const landLockPath = (root: string): string => join(hkDir(root), 'land.lock');

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
};

const holder = (file: string): number | undefined => {
  try {
    const pid = Number((JSON.parse(readFileSync(file, 'utf8')) as { pid?: unknown }).pid);
    return Number.isInteger(pid) && pid > 0 ? pid : 0;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'ENOENT' ? undefined : 0;
  }
};

const age = (file: string): number => {
  try {
    return Date.now() - statSync(file).mtimeMs;
  } catch {
    return 0;
  }
};

const create = (file: string, pid: number): boolean => {
  try {
    writeFileSync(file, JSON.stringify({ pid }), { flag: 'wx' });
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw e;
  }
};

const sleep = (ms: number): void => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/**
 * Takes the repo-wide land lock that every writer to the main checkout holds. It waits while another live process holds it and takes over a lock whose process is gone.
 * A process that holds the lock can take it again.
 * @param root The main checkout.
 * @param opts The timeout, the poll time and the age after which a lock with an unreadable holder is stale.
 * @returns The function that releases the lock. It is safe to call more than once.
 * @throws When the lock is not free after the timeout.
 */
export function acquireLandLock(root: string, opts: LandLockOptions = {}): () => void {
  const file = landLockPath(root);
  const pid = opts.pid ?? process.pid;
  const depth = held.get(file) ?? 0;
  if (depth > 0) {
    held.set(file, depth + 1);
    return once(file, () => undefined);
  }
  mkdirSync(hkDir(root), { recursive: true });
  const deadline = Date.now() + (opts.timeoutMs ?? 60_000);
  while (!create(file, pid)) {
    const other = holder(file);
    if (other === undefined) continue;
    if ((other === 0 && age(file) > (opts.staleMs ?? 10_000)) || (other > 0 && !alive(other))) {
      rmSync(file, { force: true });
      continue;
    }
    if (Date.now() > deadline) throw new Error(`the land lock ${file} is held by pid ${other}: try again`);
    sleep(opts.pollMs ?? 25);
  }
  held.set(file, 1);
  return once(file, () => {
    if (holder(file) === pid) rmSync(file, { force: true });
  });
}

function once(file: string, last: () => void): () => void {
  let done = false;
  return () => {
    if (done) return;
    done = true;
    const depth = (held.get(file) ?? 1) - 1;
    if (depth > 0) held.set(file, depth);
    else {
      held.delete(file);
      last();
    }
  };
}

/**
 * Runs a function while it holds the land lock.
 * @param root The main checkout.
 * @param run The function that reads or writes the main checkout.
 * @returns What the function gives.
 */
export function withLandLock<T>(root: string, run: () => T): T {
  const release = acquireLandLock(root);
  try {
    return run();
  } finally {
    release();
  }
}
