import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';
import { gitLimits, SESSIONS_DIR, type SessionCall } from '@eskwisit/core';

function real(path: string): string {
  if (existsSync(path)) return realpathSync(path);
  const parent = dirname(path);
  return parent === path ? path : join(real(parent), basename(path));
}

const inside = (dir: string, path: string): boolean => {
  const rel = relative(dir, path);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
};

const ignored = (main: string, path: string): boolean => {
  try {
    execFileSync('git', ['check-ignore', '-q', '--', path], { cwd: main, stdio: 'ignore', ...gitLimits() });
    return true;
  } catch {
    return false;
  }
};

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const where = (dir: string) => `Your checkout is ${dir}.`;

function pathMessage(main: string, dir: string, call: SessionCall): string | null {
  const root = real(main);
  const mine = real(dir);
  for (const file of call.paths) {
    const abs = real(isAbsolute(file) ? file : join(call.cwd ?? main, file));
    if (!inside(root, abs) || inside(mine, abs) || ignored(main, abs)) continue;
    const rel = relative(root, abs);
    if (rel.startsWith(SESSIONS_DIR)) return `${where(dir)} ${file} is in the checkout of another session. Read and edit files only in ${dir}.`;
    return `${where(dir)} Use ${join(dir, rel)} instead of ${file}. Read and edit files only in ${dir}.`;
  }
  return null;
}

function shellMessage(main: string, dir: string, call: SessionCall): string | null {
  const command = call.command ?? '';
  if (command.includes(dir) || command.includes(real(dir))) return null;
  if (call.cwd && inside(real(dir), real(call.cwd))) return null;
  const inMain = call.cwd ? inside(real(main), real(call.cwd)) : false;
  const named = new RegExp(`${escape(main)}/(?!${escape(SESSIONS_DIR)})`).test(command);
  return inMain || named ? `${where(dir)} Run every command in ${dir}: start the command with: cd ${dir} && <command>` : null;
}

/**
 * Tells why a tool call must not run: it reads or changes a file of the main checkout, or runs a command there, outside the session worktree.
 * @param main The main checkout.
 * @param dir The session worktree.
 * @param call The tool call.
 * @returns The message for the agent with the path inside the session worktree, or null when the call can run.
 */
export const guardMessage = (main: string, dir: string, call: SessionCall): string | null =>
  call.tool === 'Bash' ? shellMessage(main, dir, call) : pathMessage(main, dir, call);
