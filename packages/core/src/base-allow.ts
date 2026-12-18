import { hkCommand } from './hk-command.ts';
import type { Profile } from './profile.ts';

/** The git and jj commands that only read, or that stage or fetch. They do not remove data. */
export const SAFE_VCS = [
  'git status',
  'git diff',
  'git log',
  'git show',
  'git branch --show-current',
  'git rev-parse',
  'git ls-files',
  'git blame',
  'git add',
  'git fetch',
  'jj status',
  'jj st',
  'jj log',
  'jj diff',
  'jj show',
];

const pmRun = (pm: Profile['pm']) => (pm === 'npm' ? ['npm run', 'npm test', 'npx tsc'] : [`${pm} run`, `${pm} test`, `${pm} exec tsc`]);

/**
 * Gives the shell command starts that the coding agents can run without a question: hk, the commands of the repo, the scripts of the package manager and safe git and jj commands.
 * These starts go only into the native settings files of the agents. The hook allow list of harness.json does not get them.
 * @param profile - The repo profile.
 * @returns The command starts, without duplicates. A start matches each command that begins with it. A `{scope}` in a command is removed.
 */
export function baseAllow(profile: Pick<Profile, 'pm' | 'commands'> & { root?: string }): string[] {
  const commands = Object.values(profile.commands).flatMap((c) => {
    const cmd = c.replace(/\s*\{\w+\}/g, '').trim();
    return cmd ? [cmd] : [];
  });
  return [...new Set([hkCommand(profile), ...commands, ...pmRun(profile.pm), ...SAFE_VCS])];
}
