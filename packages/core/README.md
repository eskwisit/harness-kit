# @eskwisit/core

The core of the harnesses. It gives the `hk` command, the repo profile and the contracts for the harnesses.

## Install

```sh
pnpm add -D @eskwisit/core typescript@6
```

TypeScript 7 does not have the JavaScript API that `core` uses. Use TypeScript 5.8 to 6.

## Commands

| Command | Result |
| --- | --- |
| `hk init` | Optional. Writes `harness.json` with the values that `hk` finds in the repo. |
| `hk roles` | Shows the agent roles. A role has a task, the paths that it can change and its gate commands. |
| `hk context <paths> --role <role>` | Shows the rules for these paths and this role, then the context lines of each harness. |
| `hk sync` | Writes the hk section of `AGENTS.md`, `CLAUDE.md` and the subagent files in `.claude/agents`. The hooks do this at the start of each session. With `--check`, it only tells if the files are not current. |
| `hk help` | Shows the commands of the core and of each installed harness. |

## The profile

- `hk` finds the values of the repo when it starts. You do not run a setup command. It finds Nx, Angular CLI, the package manager, the commit scopes and the default branch.
- `hk` reads the dependencies of each `package.json` file. It finds the tools, for example NgRx, Vitest or Playwright, and the design system, for example Angular Material. `hk context` shows them.
- The commands come from Nx, Angular CLI, the scripts of `package.json` or the known tools.
- A repo without `package.json` gets a stack from its marker files: Python, Go, Rust, Maven, Gradle, .NET, Ruby, PHP, or the targets of a `Makefile`.
- The harnesses are generic. A built-in plugin connects when the repo uses its stack: `angular` and `nx`. The `conventions` and `a11y` plugins connect only when you add them to `plugins` in `harness.json`.
- The core roles are `explorer`, `reviewer`, `implementer`, `unit-tester`, `e2e-tester`, `migrator`, `docs` and `merger`. `hk roles` shows the roles of the repo.
- `harness.json` is optional. It changes only the values that you write in it.
- The JSON schema of `harness.json` is in `@eskwisit/core/harness.schema.json`. `hk init` adds this line, and your editor then shows the keys and the errors: `"$schema": "./node_modules/@eskwisit/core/harness.schema.json"`.
- `hk` finds the plugins of the repo. It always uses `gate`, `commit`, `superagent` and `notes`. It also uses each dependency that has `"hk": { "plugin": true }` in its `package.json`. `plugins` in `harness.json` adds plugins. A name that starts with `!` removes that plugin.
- `commit.sign` is `true` by default. Then `hk commit` and `hk run` make only signed commits.
- `roles` in `harness.json` changes a role: its paths, tier, commands or lines. For a new role, `does` and `write` are necessary. `hk init` finds the e2e tool, Playwright or Cypress. Then it sets the `e2e` command and the paths of the `e2e-tester` role.
- `thinking` sets the thinking level of the agents. The tier gives the default: `small` gets `low`, `mid` gets `medium`, `large` gets `high`. Example: `"thinking": { "max": "medium", "roles": { "reviewer": "high" } }`. An agent does not use a level above `max`.
- `worktrees.exclude` has path globs. `hk run` does not put a ticket with a path in this list in a worktree. The ticket runs alone in the main checkout. With `**`, `hk run` makes no worktree and the hk section tells agents not to make one.
- hk finds jj: in a colocated jj repo with `jj` installed, `hk commit` and `hk run` record the history with jj. Else they use git.

## Contracts

A harness gives one `plugin` object from its `./plugin` export. It can have:

- `id` and `detect`: the name of a built-in plugin and the test that connects it to a stack.
- `rules` and `roles`: the agent rules and the roles of the harness.
- `commands`: the `hk` subcommands of the harness.
- `checks`: the checks that `hk gate` runs.
- `context`: the lines that `hk context` adds.
- `learn`: stores the lesson of a worker, a trap and its fix.

To add a harness to a repo, make a package with `"hk": { "plugin": true }` and a `./plugin` export. Add it to the dependencies. A pnpm workspace package works: `"@app/harness": "workspace:*"`.

`core` also gives the `Check`, `Finding` and `Proof` types, and the git and jj helpers.

## License

MIT
