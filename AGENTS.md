# Agents

<!-- hk:start -->

Rules of hk. To print the current rules, run: `pnpm hk rules`.

- Before you change files, run: `pnpm hk context <paths> --role <role>`. Roles: `pnpm hk roles`.
- Before you stop, run: `pnpm hk gate <role>`. Correct each finding. Do not bypass a check.
- Commit only with: `pnpm hk commit -m "<type>(<scope>): <summary>" -- <paths>`.
- For a request that changes files of more than one role, run: `pnpm hk plan "<request>"`, then `pnpm hk run`.
- Divide each request into parts. Give each independent part to a subagent `hk-<role>`. Start all of them in one message, so that they run at the same time. Roles: `pnpm hk roles`.
- If your agent does not run `pnpm hk hook`, run `pnpm hk agents start --role <role> --goal "<goal>"` for each subagent, then `pnpm hk agents end <id>`. To see all agents, run: `pnpm hk agents`.
- Write the prose of docs and notes in ASD-STE100. This rule is not for code or commit messages. Check it with: `pnpm hk ste <files>`.
- Correct each finding of the gate. Do not tell the user about a finding that you can correct. Tell the user only about a finding that you cannot correct.
- Do not write comments in code.
- Write a doc comment on each exported declaration and public method: JSDoc in TypeScript and JavaScript. Do not write a doc comment on other code.
- Found a trap: make it a test or a lint rule. Else run: `pnpm hk notes add "<cause> -> <fix>" --path <file or folder>`.
- A gotcha is incorrect or expired: `pnpm hk notes rm <file> "<words of the gotcha>"`.
<!-- hk:end -->
