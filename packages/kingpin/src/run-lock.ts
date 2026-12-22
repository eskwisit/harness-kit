import { mkdirSync, readFileSync, rmSync, watch, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hkDir } from './store.ts';

/** Options of `acquireRunLock`. */
export type LockOptions = { log: (line: string) => void; pollMs?: number; pid?: number };

/** Path of the repo-wide runner lock file. */
export const lockPath = (root: string): string => join(hkDir(root), 'run.lock');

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

const create = (file: string, pid: number): boolean => {
  try {
    writeFileSync(file, JSON.stringify({ pid, started: new Date().toISOString() }), { flag: 'wx' });
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw e;
  }
};

const pause = (dir: string, ms: number): Promise<void> =>
  new Promise((resolve) => {
    let watcher: ReturnType<typeof watch> | undefined;
    const end = () => {
      clearTimeout(timer);
      watcher?.close();
      resolve();
    };
    const timer = setTimeout(end, ms);
    try {
      watcher = watch(dir, (_event, name) => {
        if (!name || name === 'run.lock') end();
      });
      watcher.on('error', () => undefined);
    } catch {
      watcher = undefined;
    }
  });

/**
 * Take the repo-wide runner lock. Waits while a live hk run holds it, takes over a stale lock.
 * Returns a release function that is safe to call more than once.
 */
export async function acquireRunLock(root: string, opts: LockOptions): Promise<() => void> {
  const dir = hkDir(root);
  const file = lockPath(root);
  const pid = opts.pid ?? process.pid;
  mkdirSync(dir, { recursive: true });
  let told = false;
  for (;;) {
    if (create(file, pid)) break;
    const other = holder(file);
    if (other === undefined) continue;
    if (other === 0 || !alive(other)) {
      rmSync(file, { force: true });
      continue;
    }
    if (!told) {
      opts.log(`another hk run is active (pid ${other}) and it starts new todo tickets too. This hk run waits, then starts.`);
      told = true;
    }
    await pause(dir, opts.pollMs ?? 2000);
  }
  let released = false;
  const signals: NodeJS.Signals[] = ['SIGINT', 'SIGTERM'];
  const release = () => {
    if (released) return;
    released = true;
    for (const s of signals) process.removeListener(s, onSignal);
    if (holder(file) === pid) rmSync(file, { force: true });
  };
  const onSignal = (signal: NodeJS.Signals) => {
    release();
    process.kill(process.pid, signal);
  };
  for (const s of signals) process.once(s, onSignal);
  return release;
}

/**
 * Gives the pid of the live process that holds the run lock of the repo.
 * @param root - The repo root.
 * @returns The pid, or undefined when no live process holds the lock.
 */
export function lockHolder(root: string): number | undefined {
  const pid = holder(lockPath(root));
  return pid && alive(pid) ? pid : undefined;
}
