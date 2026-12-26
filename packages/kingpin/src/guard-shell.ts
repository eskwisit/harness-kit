import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';
import { SESSIONS_DIR, type SessionCall, type SessionHooks } from '@eskwisit/core';
import { inside, real } from './real-path.ts';

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const quote = (path: string) => (/^[\w@%+=:,./-]+$/.test(path) ? path : `'${path.replace(/'/g, `'\\''`)}'`);

const MOVE = /(?:^|[\s;&|(){}`'"])(?:cd|pushd|popd|chdir)(?=$|[\s;&|)'"`])[ \t]*([^\s;&|)`]*)/g;
const INNER_FOLDER = /^['"]?(?:\.\/)?[\w@][\w@./+-]*['"]?$/;
const PARENT = /(?:^|[\s'"`=:(/<>])\.\.(?=$|[\s/'"`;&|)])/;
const SIMPLE = /^(?:&&|\|(?!\|)|>&|&>|[^;&|\n])*$/;

const movesAway = (command: string) => PARENT.test(command) || [...command.matchAll(MOVE)].some((m) => !INNER_FOLDER.test(m[1] ?? ''));

function spellings(main: string): string[] {
  const roots = [...new Set([main, real(main)])];
  const home = homedir();
  const short = roots.filter((r) => inside(home, r) && r !== home).map((r) => relative(home, r));
  return [...roots, ...short.flatMap((s) => [`~/${s}`, `$HOME/${s}`, `\${HOME}/${s}`])];
}

const names = (command: string, main: string) =>
  new RegExp(`(?:${spellings(main).map(escape).join('|')})(?![\\w.-])|(?:^|[\\s'"=:(/])${escape(SESSIONS_DIR)}(?![\\w-])`).test(command);

function start(command: string, folder: string): string {
  return SIMPLE.test(command) ? `cd ${quote(folder)} && ${command}` : `cd ${quote(folder)}\n${command}`;
}

/**
 * Checks a shell command of a session. A command that would run in the main checkout gets a first `cd` to the same folder of the session worktree.
 * A command with more than `&&` and pipes gets the `cd` on its own line, so that lists, heredocs and a last `&` keep their meaning.
 * @param main The main checkout.
 * @param dir The session worktree.
 * @param call The tool call.
 * @returns The corrected command, the message that denies a command that names the main checkout or moves to a different folder, or null when the command can run.
 */
export function guardShell(main: string, dir: string, call: SessionCall): ReturnType<SessionHooks['guard']> {
  const command = call.command ?? '';
  const root = real(main);
  const mine = real(dir);
  if (!command.trim() || command.includes(dir) || command.includes(mine)) return null;
  const cwd = call.cwd ? real(call.cwd) : null;
  if (cwd && inside(mine, cwd)) return null;
  const reason = `Your checkout is ${dir}. Run every command in ${dir}: start the command with: cd ${quote(dir)} && <command>`;
  if (!cwd || !inside(root, cwd)) return new RegExp(`${escape(main)}/(?!${escape(SESSIONS_DIR)})`).test(command) ? reason : null;
  const folder = join(dir, relative(root, cwd));
  const clear = !inside(join(root, SESSIONS_DIR), cwd) && existsSync(folder) && !names(command, main) && !movesAway(command);
  return clear ? { reason, command: start(command, folder) } : reason;
}
