import { shellParts } from '@eskwisit/core';

/** One call of the hk CLI in a shell command. */
export interface HkCall {
  /** The subcommand word, or null when the shell can make the word at run time. An empty string is a call with no subcommand. */
  sub: string | null;
  /** The words after the subcommand. */
  args: string[];
}

const LINE_JOIN = /\\\r?\n/g;
const WORDS = /[\s()]+/;
const SHELL_QUOTING = /['"\\`]/g;
const CLOSING_QUOTES = /['"]+$/;
const PLAIN = /^-{0,2}[A-Za-z0-9][\w-]*$/;
const FEEDS_ARGS = new Set(['xargs', 'parallel']);

const isHk = (word: string): boolean => word.replace(SHELL_QUOTING, '').split('/').pop()?.toLowerCase() === 'hk';
const LAUNCHERS = new Set(['pnpm', 'exec', 'npx', 'yarn', 'bunx', 'bun', 'dlx', 'run', 'xargs', 'parallel', 'sh', 'bash', 'zsh', 'eval', 'env', 'sudo', 'command', 'time', 'nohup', '$', 'if', 'then', 'else', 'elif', 'do', 'while', 'until', '!', '{', 'timeout', 'nice', 'watch', 'stdbuf', '-exec', '-execdir', '-ok', '-okdir']);

const ENV = /^\w+=/;

/** Tells if the word at i can be the hk command: the first word after env assignments, a word in a backtick, or a word after a launcher such as pnpm, env, sh -c or xargs. An argument such as the pattern of grep is not. */
const inCommandPosition = (words: string[], i: number): boolean =>
  words.slice(0, i).every((w) => ENV.test(w)) || !!words[i]?.startsWith('`') || words.slice(0, i).some((w) => LAUNCHERS.has(w.replace(SHELL_QUOTING, '')));

function subcommand(word: string | undefined, fed: boolean): string | null {
  if (word === undefined) return fed ? null : '';
  const bare = word.replace(CLOSING_QUOTES, '');
  return PLAIN.test(bare) ? bare : null;
}

function partCalls(part: string): HkCall[] {
  const words = part.split(WORDS).filter(Boolean);
  return words.flatMap((w, i) => {
    if (!isHk(w) || !inCommandPosition(words, i)) return [];
    const fed = words.slice(0, i).some((x) => FEEDS_ARGS.has(x.replace(SHELL_QUOTING, '')));
    return [{ sub: subcommand(words[i + 1], fed), args: words.slice(i + 2) }];
  });
}

/**
 * Finds each hk call in a shell command, in any position and also inside quotes, `sh -c` or `eval`, and reads its subcommand word.
 * A subcommand that is not a plain literal word (a quote, `$`, a backtick, a backslash, a glob or a redirect), or that `xargs` gives, gets null.
 * @param cmd - The shell command.
 * @returns The hk calls, in the order of the command.
 */
export const hkCalls = (cmd: string): HkCall[] => shellParts(cmd.replace(LINE_JOIN, '')).flatMap(partCalls);

/**
 * Finds the hk call that approves a protected change: its literal subcommand is `approve`.
 * @param cmd - The shell command.
 * @returns The call, or undefined.
 */
export const approveCall = (cmd: string): HkCall | undefined => hkCalls(cmd).find((c) => c.sub === 'approve');

/**
 * Tells if the command calls hk with a subcommand that the shell makes at run time, so that the hook cannot read it.
 * @param cmd - The shell command.
 * @returns True when one hk call has no literal subcommand.
 */
export const hidesHkSubcommand = (cmd: string): boolean => hkCalls(cmd).some((c) => c.sub === null);
