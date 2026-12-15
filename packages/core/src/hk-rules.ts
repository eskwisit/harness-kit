import { agentRules } from './agent-settings.ts';
import { hasMumble } from './has-mumble.ts';
import { docStyles } from './languages.ts';
import type { Profile } from './profile.ts';
import { hkCommand } from './hk-command.ts';

/**
 * Gives the rules of hk that a subagent follows besides its own context and gate lines. A subagent starts no other subagent, so these rules have no line about plan, run or agents.
 * @param profile - The repo profile.
 * @returns The rule lines, each without a list marker.
 */
export function subagentRules(profile: Profile): string[] {
  const hk = hkCommand(profile);
  return [
    `Commit only with: \`${hk} commit -m "<type>(<scope>): <summary>" -- <paths>\`.`,
    ...worktreeRule(profile, hk),
    ...proseRules(profile, hk),
  ];
}

function worktreeRule(profile: Profile, hk: string): string[] {
  return profile.worktrees.exclude.includes('**') ? [`Work in this checkout. Do not make a git worktree. \`${hk} run\` does one ticket at a time here.`] : [];
}

function proseRules(profile: Profile, hk: string): string[] {
  return [
    `Write the prose of docs and notes in ASD-STE100. This rule is not for code or commit messages. Check it with: \`${hk} ste <files>\`.`,
    'Correct each finding of the gate. Do not tell the user about a finding that you can correct. Tell the user only about a finding that you cannot correct.',
    'Do not write comments in code.',
    `Write a doc comment on each exported declaration and public method: ${docStyles(profile)}. Do not write a doc comment on other code.`,
    `Found a trap: make it a test or a lint rule. Else run: \`${hk} notes add "<cause> -> <fix>" --path <file or folder>\`.`,
    `A gotcha is incorrect or expired: \`${hk} notes rm <file> "<words of the gotcha>"\`.`,
  ];
}

/**
 * Gives the rules of hk for the agents of the repo. The hook gives them to the agent at the start of each session.
 * @param profile - The repo profile.
 * @returns The rule lines, each with a list marker.
 */
export function hkRules(profile: Profile): string[] {
  const hk = hkCommand(profile);
  return [
    `Before you change files, run: \`${hk} context <paths> --role <role>\`. Roles: \`${hk} roles\`.`,
    `Before you stop, run: \`${hk} gate <role>\`. Correct each finding. Do not bypass a check.`,
    `Commit only with: \`${hk} commit -m "<type>(<scope>): <summary>" -- <paths>\`.`,
    `For a request that changes files of more than one role, run: \`${hk} plan "<request>"\`, then \`${hk} run\`.`,
    ...worktreeRule(profile, hk),
    `Divide each request into parts. Give each independent part to a subagent \`hk-<role>\`. Start all of them in one message, so that they run at the same time. Roles: \`${hk} roles\`.`,
    `If your agent does not run \`${hk} hook\`, run \`${hk} agents start --role <role> --goal "<goal>"\` for each subagent, then \`${hk} agents end <id>\`. To see all agents, run: \`${hk} agents\`.`,
    ...proseRules(profile, hk),
    ...agentRules(profile.agents, hk, hasMumble(profile.root)),
  ].map((l) => `- ${l}`);
}
