# Agents

- Each harness must work in Claude Code, pi, PI-Desktop, Codex, Cursor and Antigravity. A change to the hooks, the subagent files or the CLI must keep all six agents in sync. Add a test for each agent.
- No command for the user: a hook, gate or CLI message must not tell the user to run a command. The message tells the agent which hk command to run. If the change must have the approval of the user, that hk command gets the approval in the session.

<!-- hk:start -->
hk writes this section at the start of each session. Write your own text before or after it.

- Before you change files, run: `pnpm hk context <paths> --role <role>`. Roles: `pnpm hk roles`.
- Before you stop, run: `pnpm hk gate <role>`. Correct each finding. Do not bypass a check.
- Commit only with: `pnpm hk commit -m "<type>(<scope>): <summary>" -- <paths>`.
- For a request that changes files of more than one role, run: `pnpm hk plan "<request>"`, then `pnpm hk run`.
- Give a specific task to the subagent `hk-<role>`. Roles: `pnpm hk roles`.
- If your agent does not run `pnpm hk hook`, run `pnpm hk agents start --role <role> --goal "<goal>"` for each subagent, then `pnpm hk agents end <id>`. To see all agents, run: `pnpm hk agents`.
- Write prose in ASD-STE100. Check it with: `pnpm hk ste <files>`.
- Do not write comments in code.
- Write a doc comment on each exported declaration and public method: JSDoc in TypeScript and JavaScript. Do not write a doc comment on other code.
- Found a trap: make it a test or a lint rule. Else run: `pnpm hk notes add "<cause> -> <fix>" --path <file or folder>`.
- A gotcha is incorrect or expired: `pnpm hk notes rm <file> "<words of the gotcha>"`.
<!-- hk:end -->
