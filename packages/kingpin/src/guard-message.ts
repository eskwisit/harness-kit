import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, relative, sep } from 'node:path';
import { gitLimits, SESSIONS_DIR, type SessionCall, type SessionHooks } from '@eskwisit/core';
import { guardShell } from './guard-shell.ts';
import { inside, real } from './real-path.ts';

type Verdict = ReturnType<SessionHooks['guard']>;

const READS = new Set(['Read', 'Grep', 'Glob']);

/**
 * Tells if a tool only reads files.
 * @param tool The tool name.
 * @returns True for Read, Grep and Glob.
 */
export const readsOnly = (tool: string): boolean => READS.has(tool);

const ignored = (main: string, path: string): boolean => {
  try {
    execFileSync('git', ['check-ignore', '-q', '--', path], { cwd: main, stdio: 'ignore', ...gitLimits() });
    return true;
  } catch {
    return false;
  }
};

const where = (dir: string) => `Your checkout is ${dir}.`;

const use = (dir: string, target: string, file: string) => `${where(dir)} Use ${target} instead of ${file}. Read and edit files only in ${dir}.`;

function absolute(main: string, call: SessionCall, file: string): string {
  if (file.startsWith('~/')) return join(homedir(), file.slice(2));
  return isAbsolute(file) ? file : join(call.cwd ?? main, file);
}

const top = (rel: string) => rel.split(sep)[0] ?? '';

function guardRead(main: string, dir: string, call: SessionCall): Verdict {
  const root = real(main);
  const mine = real(dir);
  const files = call.paths.length || call.tool === 'Read' ? call.paths : [call.cwd ?? main];
  let reason = '';
  const paths = files.map((file) => {
    const abs = real(absolute(main, call, file));
    const rel = relative(root, abs);
    const target = join(dir, rel);
    if (!inside(root, abs) || inside(mine, abs) || [SESSIONS_DIR, '.git'].includes(top(rel))) return file;
    if (!existsSync(target) || real(target) === abs) return file;
    reason ||= use(dir, target, file);
    return target;
  });
  return reason ? { reason, paths } : null;
}

function guardWrite(main: string, dir: string, call: SessionCall): Verdict {
  const root = real(main);
  const mine = real(dir);
  const paths: string[] = [];
  let reason = '';
  for (const file of call.paths) {
    const abs = real(absolute(main, call, file));
    if (!inside(root, abs) || inside(mine, abs) || ignored(main, abs)) {
      paths.push(file);
      continue;
    }
    const rel = relative(root, abs);
    if (top(rel) === SESSIONS_DIR) return `${where(dir)} ${file} is in the checkout of another session. Read and edit files only in ${dir}.`;
    const target = join(dir, rel);
    const unclear = top(rel) === '.git' || file.startsWith('@') || (existsSync(abs) && !existsSync(target));
    if (unclear) return use(dir, target, file);
    reason ||= use(dir, target, file);
    paths.push(target);
  }
  return reason ? { reason, paths } : null;
}

/**
 * Checks where a tool call works: it must read and change the files of the session worktree, and run commands there, not in the main checkout.
 * A read of a file that only the main checkout has can run.
 * @param main The main checkout.
 * @param dir The session worktree.
 * @param call The tool call.
 * @returns The correction of the call, the message that denies it when no correction is clear, or null when the call can run.
 */
export function guardMessage(main: string, dir: string, call: SessionCall): Verdict {
  if (call.tool === 'Bash') return guardShell(main, dir, call);
  return readsOnly(call.tool) ? guardRead(main, dir, call) : guardWrite(main, dir, call);
}
