import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { killGroup } from './proc-group.ts';

/** A tracked gate subprocess. */
export type ProcRecord = { pid: number; pgid: number; root: string; role: string; cmd: string; started: string; owner?: number };

function dir(root: string): string | null {
  const res = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root, encoding: 'utf8' });
  return res.status === 0 ? join(res.stdout.trim(), 'hk', 'procs') : null;
}

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
};

/** Record a running process under the repo's git common dir. */
export function register(rec: ProcRecord): void {
  const d = dir(rec.root);
  if (!d) return;
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, `${rec.pid}.json`), JSON.stringify(rec));
}

/** Remove a process record. */
export function unregister(root: string, pid: number): void {
  const d = dir(root);
  if (d) rmSync(join(d, `${pid}.json`), { force: true });
}

/** List live recorded processes, deleting records of dead ones. */
export function listProcs(root: string): ProcRecord[] {
  const d = dir(root);
  if (!d) return [];
  let names: string[];
  try {
    names = readdirSync(d).filter((n) => n.endsWith('.json'));
  } catch {
    return [];
  }
  const out: ProcRecord[] = [];
  for (const n of names) {
    try {
      const rec = JSON.parse(readFileSync(join(d, n), 'utf8')) as ProcRecord;
      if (alive(rec.pid)) out.push(rec);
      else rmSync(join(d, n), { force: true });
    } catch {
      rmSync(join(d, n), { force: true });
    }
  }
  return out;
}

/** Kill a registered process group of this repo; false if unknown. */
export function killProc(root: string, pid: number): boolean {
  const rec = listProcs(root).find((p) => p.pid === pid);
  if (!rec) return false;
  killGroup(rec.pgid);
  return true;
}
