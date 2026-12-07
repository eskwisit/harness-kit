# Agents

hk sync writes this file. Do not edit it.

- Before you change files, run: `pnpm hk context <paths> --role <role>`. Roles: `pnpm hk roles`.
- Before you stop, run: `pnpm hk gate <role>`. Correct each finding. Do not bypass a check.
- Commit only with: `pnpm hk commit -m "<type>(<scope>): <summary>" -- <paths>`.
- For parallel work, run: `pnpm hk plan "<request>"`, then `pnpm hk run`.
- Write prose in ASD-STE100. Check it with: `pnpm hk ste <files>`.
- Do not write comments in code. Write a JSDoc on each exported declaration and public method only.
- Found a trap: make it a test or a lint rule. Else run: `pnpm hk notes add gotcha "<title>" --paths "<globs>" --body "<cause -> fix>"`.
- Made a selection that others must follow: `pnpm hk notes add decision "<title>" --paths "<globs>" --body "<context -> selection -> why>"`.
- A note is incorrect: edit it. A note is expired: `pnpm hk notes retire <slug> [--by <new-slug>]`.
