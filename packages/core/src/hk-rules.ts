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
  if (profile.worktrees.exclude.includes('**')) return [`Work in this checkout. Do not make a git worktree. \`${hk} run\` does one ticket at a time here.`];
  if (!profile.worktrees.sessions) return [];
  return ['Work in the session checkout that hk gave at the start of the session, inside .hk-sessions. Run every command there and read and change files only there. hk lands your change in the main checkout at the end of each turn and merges conflicts itself. Make no worktree yourself. Do not merge, and do not tell the user to merge.'];
}

function proseRules(profile: Profile, hk: string): string[] {
  return [
    `Write the prose of docs and notes in ASD-STE100. This rule is not for code or commit messages. Check it with: \`${hk} ste <files>\`.`,
    `Start the gate with \`${hk} gate <role> --fast --background\`, then run \`${hk} gate --wait <id>\` until it ends. Each call returns within 1 min.`,
    `Never kill a process that hk did not start for this repo. Use \`${hk} ps\` and \`${hk} ps --kill <pid>\`.`,
    'Correct each finding of the gate. Do not tell the user about a finding that you can correct. Tell the user only about a finding that you cannot correct.',
    'Do not write comments in code.',
    `Write a doc comment on each exported declaration and public method: ${docStyles(profile)}. Do not write a doc comment on other code.`,
    'End each work with a reply of the outcome and the blockers only, in at most 5 lines. Do not recap the steps. Do not suggest tasks and do not offer more work.',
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
    `A subagent runs \`${hk} gate <role> --fast --background\` before it stops. This gate runs the checks, the typecheck and the lint of the changed files of the subagent. Correct each finding. Do not bypass a check.`,
    `The coordinator runs \`${hk} gate all\` one time, after all subagents end. If the gate fails, the coordinator gives the findings to the subagent that changed the failing files, and resumes it. If no such subagent exists, the coordinator gives the findings to a new \`hk-implementer\`. Then the coordinator runs \`${hk} gate all\` again. After 2 failed loops, the coordinator tells the user.`,
    `Commit only with: \`${hk} commit -m "<type>(<scope>): <summary>" -- <paths>\`.`,
    `For a request that changes files of more than one role, run: \`${hk} plan "<request>"\`, then start the run with \`${hk} run --background\`. Then run \`${hk} run --wait\` until it ends. Each call returns within 1 min.`,
    ...worktreeRule(profile, hk),
    `Divide each request into parts. Give each independent part to a subagent \`hk-<role>\`. Start all of them in one message, so that they run at the same time. Roles: \`${hk} roles\`.`,
    `If your agent does not run \`${hk} hook\`, run \`${hk} agents start --role <role> --goal "<goal>"\` for each subagent, then \`${hk} agents end <id>\`. To see all agents, run: \`${hk} agents\`.`,
    ...proseRules(profile, hk),
    ...agentRules(profile.agents, hk, hasMumble(profile.root)),
  ].map((l) => `- ${l}`);
}
