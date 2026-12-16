import { spawn } from 'node:child_process';
import { register, unregister } from './proc-registry.ts';

const CAP = 256 * 1024 * 1024;

type GroupOptions = { cwd: string; timeoutMs: number; heartbeatMs: number; onBeat?: (elapsedMs: number) => void; root?: string; role?: string };
type GroupResult = { status: number | null; out: string; timedOut: boolean };

const groupAlive = (pgid: number): boolean => {
  try {
    process.kill(-pgid, 0);
    return true;
  } catch {
    return false;
  }
};

const signal = (pgid: number, sig: NodeJS.Signals): void => {
  try {
    process.kill(-pgid, sig);
  } catch {
    return;
  }
};

/** SIGTERM a process group, then SIGKILL it after graceMs if still alive. */
export function killGroup(pgid: number, graceMs = 5000): void {
  signal(pgid, 'SIGTERM');
  setTimeout(() => {
    if (groupAlive(pgid)) signal(pgid, 'SIGKILL');
  }, graceMs).unref();
}

function guard(pgid: number): () => void {
  const kill = () => signal(pgid, 'SIGKILL');
  const on = (sig: NodeJS.Signals) => () => {
    kill();
    process.kill(process.pid, sig);
  };
  const int = on('SIGINT');
  const term = on('SIGTERM');
  process.once('SIGINT', int);
  process.once('SIGTERM', term);
  process.once('exit', kill);
  return () => {
    kill();
    process.off('SIGINT', int);
    process.off('SIGTERM', term);
    process.off('exit', kill);
  };
}

/** Run a shell command in its own process group with timeout, heartbeat and cleanup. */
export function runGroup(cmd: string, o: GroupOptions): Promise<GroupResult> {
  return new Promise((resolve) => {
    const child = spawn(cmd, { cwd: o.cwd, shell: true, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const pgid = child.pid!;
    const start = Date.now();
    const chunks: Buffer[] = [];
    let size = 0;
    let timedOut = false;
    const collect = (b: Buffer) => {
      if (size >= CAP) return;
      chunks.push(b);
      size += b.length;
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    if (o.root) register({ pid: pgid, pgid, root: o.root, role: o.role ?? '', cmd, started: new Date(start).toISOString(), owner: process.pid });
    const release = guard(pgid);
    const beat = o.onBeat ? setInterval(() => o.onBeat!(Date.now() - start), o.heartbeatMs) : undefined;
    const timer = setTimeout(() => {
      timedOut = true;
      killGroup(pgid, 2000);
    }, o.timeoutMs);
    let done = false;
    const finish = (status: number | null) => {
      if (done) return;
      done = true;
      clearInterval(beat);
      clearTimeout(timer);
      release();
      if (o.root) unregister(o.root, pgid);
      resolve({ status, out: Buffer.concat(chunks).toString('utf8'), timedOut });
    };
    child.on('error', () => finish(null));
    child.on('close', (code) => finish(code));
  });
}
