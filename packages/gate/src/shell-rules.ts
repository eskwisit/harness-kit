import { DESTRUCTIVE, matchesCommand, PUSH, shellParts, type Profile } from '@eskwisit/core';
import { approveCall, hidesHkSubcommand, hkCalls } from './hk-calls.ts';
import { approvalPrompt } from './approval-prompt.ts';

/** The decision of hk on one shell command: run it, ask the user first, or block it. */
export type ShellDecision = { decision: 'allow' } | { decision: 'ask' | 'deny'; reason: string };

const START = String.raw`^(?:\w+=\S*\s+)*(?:(?:sudo|command|env|time|nohup|exec)\s+)*(?:(?:(?:ba|z)?sh\s+-c|eval)\s+)?['"]?`;
const GIT_OPTIONS = String.raw`(?:\s+(?:-[cC]\s+\S+|--(?:git-dir|work-tree|namespace|exec-path)\s+\S+|-\S+))*`;
const JJ_OPTIONS = String.raw`(?:\s+(?:(?:-R|--repository|--config|--config-toml|--at-op|--at-operation|--color)\s+\S+|-\S+))*`;

/** The patterns of one simple command that makes a commit outside hk commit or skips the hooks. They match the subcommand, not a word in the arguments. */
export const RAW_COMMIT = [
  new RegExp(`${START}git${GIT_OPTIONS}\\s+commit\\b`),
  new RegExp(`${START}jj${JJ_OPTIONS}\\s+(commit|describe|desc|ci|metaedit)\\b`),
  /--no-verify\b/,
];

const HK_COMMIT = /\bhk\s+commit\b/;
const HK_PART = /^(pnpm (exec )?|npx |yarn |bunx )?hk\b/;
const runner = (pm: string) => (pm === 'npm' ? 'npx' : pm === 'pnpm' ? 'pnpm exec' : pm);
const ask = (reason: string): ShellDecision => ({ decision: 'ask', reason });
const deny = (reason: string): ShellDecision => ({ decision: 'deny', reason });

/**
 * Decides on one shell command with the agent settings of the profile.
 * A deny pattern blocks the command. A command outside a non-empty allow list goes to the user.
 * @param profile - The repo profile.
 * @param cmd - The shell command.
 * @returns The decision, with the reason for the agent or the user.
 */
export function shellDecision(profile: Profile, cmd: string): ShellDecision {
  const a = profile.agents;
  const parts = shellParts(cmd);
  if (approveCall(cmd)) return ask(approvalPrompt(cmd));
  if (hidesHkSubcommand(cmd)) return ask(`The agent wants to run hk with a subcommand that the shell makes when the command runs: ${cmd}`);
  if (hkCalls(cmd).some((c) => c.sub === 'ticket' && c.args[0] !== undefined && (c.args[0] === 'ok' || !/^[\w-]+$/.test(c.args[0])))) return ask(`The agent wants to start the draft tickets of hk plan: ${cmd}. Its last reply shows the tickets.`);
  const denied = parts.find((p) => a.shell.deny.some((d) => matchesCommand(d, p)));
  if (denied) return deny(`harness.json denies this command: ${denied}. Do not run it.`);
  if (!a.push && PUSH.test(cmd)) return deny('harness.json does not let the agents push. The user pushes.');
  const hkCommit = HK_COMMIT.test(cmd);
  if (!hkCommit && parts.some((p) => RAW_COMMIT.some((r) => r.test(p)))) {
    return deny(`Do not commit with git or jj, and do not skip the hooks. Commit with: ${runner(profile.pm)} hk commit -m "<type>(<scope>): <summary>" -- <paths>. Change the message of a jj commit with: ${runner(profile.pm)} hk commit describe <rev> -m "<type>(<scope>): <summary>"`);
  }
  if (hkCommit && !a.commit) return ask(`The agent wants to commit: ${cmd}`);
  if (a.ask === 'destructive' && DESTRUCTIVE.some((r) => r.test(cmd))) return ask(`This command can remove data: ${cmd}`);
  const outside = a.shell.allow.length ? parts.find((p) => !HK_PART.test(p) && !a.shell.allow.some((x) => matchesCommand(x, p))) : undefined;
  if (outside) return ask(`This command is not in the allow list of harness.json: ${outside}`);
  return { decision: 'allow' };
}
