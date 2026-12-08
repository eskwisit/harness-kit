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
| `hk init` | Writes `harness.json` with the values that `hk` finds in the repo. |
| `hk roles` | Shows the agent roles. A role has a task, the paths that it can change and its gate commands. |
| `hk context <paths> --role <role>` | Shows the rules for these paths and this role, then the context lines of each harness. |
| `hk sync` | Writes `AGENTS.md` and `CLAUDE.md`. With `--check`, it only tells if the files are not current. |
| `hk help` | Shows the commands of the core and of each installed harness. |

## The profile

- `hk` finds the values of the repo: Nx or Angular CLI, pnpm or npm, the commit scopes.
- `harness.json` is optional. It changes only the values that you write in it.
- The JSON schema of `harness.json` is in `@eskwisit/core/harness.schema.json`. `hk init` adds this line, and your editor then shows the keys and the errors: `"$schema": "./node_modules/@eskwisit/core/harness.schema.json"`.
- `plugins` in `harness.json` sets the harnesses that `hk` uses. By default, `hk` uses `gate`, `commit`, `superagent` and `notes`.
- `commit.sign` is `true` by default. Then `hk commit` and `hk run` make only signed commits.
- `roles` in `harness.json` changes a role: its paths, tier, commands or lines. `hk init` finds the e2e tool, Playwright or Cypress. Then it sets the `e2e` command and the paths of the `e2e-tester` role.
- `vcs` is `git` or `jj`. With `jj`, `hk commit` and `hk run` record the history with jj.

## Contracts

A harness gives one `plugin` object. It can have:

- `commands`: the `hk` subcommands of the harness.
- `checks`: the checks that `hk gate` runs.
- `context`: the lines that `hk context` adds.

`core` also gives the `Check`, `Finding` and `Proof` types, and the git and jj helpers.

## License

MIT
