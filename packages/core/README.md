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
| `hk init` | Optional. Writes a small `harness.json`. It holds the detected `commands`. |
| `hk rules` | Shows the hk rules. The hooks give them to the agent at the start of each session. Use it in an agent that does not run `hk hook`. |
| `hk roles` | Shows the agent roles. A role has a task, the paths that it can change and its gate commands. |
| `hk context <paths> --role <role>` | Shows the rules for these paths and this role, then the context lines of each harness. |
| `hk sync` | Writes the hk section of one line in `AGENTS.md`. A long hk section of an older release becomes this line. It also writes `CLAUDE.md` and the subagent files in `.claude/agents`. It also writes the PI-Desktop subagent files in `~/.agents/subagents`. It also adds `allow` entries for the hk commands to the settings of Claude Code, Codex and Cursor. It also adds the hk sessions folder to `permissions.additionalDirectories` in `.claude/settings.local.json`. The hooks do this at the start of each session. With `--check`, it only tells if the files are not current. |
| `hk agents` | Shows the subagents of all sessions and of `hk run`: the role, the model, the status, the time and the task. With `--watch`, it shows them again each second. `hk agents start --role <role> --goal "<goal>"` and `hk agents end <id>` add a subagent to the list for an agent that does not run `hk hook`. |
| `hk help` | Shows the commands of the core and of each installed harness. |

## The profile

- `hk` finds the values of the repo when it starts. You do not run a setup command. It finds Nx, Angular CLI, the package manager, the commit scopes and the default branch.
- `hk` reads the dependencies of each `package.json` file. It finds the tools, for example NgRx, Vitest or Playwright, and the UI libraries, for example Angular Material. `hk context` shows them.
- `design` in `harness.json` gives the design files of the UI. Export a Claude artifact or a Figma frame to a repo file. `hk context` tells the agent to read them before UI work.
- The commands come from Nx, Angular CLI, the scripts of `package.json` or the known tools.
- The `format` command uses Prettier only when the repo has a Prettier config: `.prettierrc*`, `prettier.config.*` or a `prettier` key in `package.json`. Prettier reads its rules from that config.
- The `style` command uses Stylelint on the CSS and SCSS files only when the repo has a Stylelint config: `.stylelintrc*`, `stylelint.config.*` or a `stylelint` key in `package.json`.
- A repo without `package.json` gets a stack from its marker files: Python, Go, Rust, Maven, Gradle, .NET, Ruby, PHP, C++ (`CMakeLists.txt`), or the targets of a `Makefile`.
- hk gives the doc comment rule and the bypass rule of each language that it finds: JSDoc in TypeScript, rustdoc in Rust, Doxygen in C++ and more. Each rule applies only to the files of its language.
- The harnesses are generic. A built-in plugin connects when the repo uses its stack: `angular`, `nx` and `ui`. The `conventions` and `a11y` plugins connect only when you add them to `plugins` in `harness.json`.
- The `ui` plugin connects when the repo uses a UI tool, for example Tailwind CSS, Stylelint, Angular Material, PrimeNG, Bootstrap, Foundation or Storybook. `hk context` then shows the config files and the rules of each tool.
- The core roles are `explorer`, `reviewer`, `implementer`, `designer`, `unit-tester`, `e2e-tester`, `migrator`, `docs` and `merger`. `hk roles` shows the roles of the repo.
- The `implementer` role writes the TypeScript first. Then the `designer` role writes the templates, the styles and the stories. `implementer` must not change an existing template or style. It can make the files of a new component.
- `harness.json` is optional. It changes only the values that you write in it. A key that is not in the file keeps its detected default.
On the first `hk sync` after an update, hk removes each value of an old `harness.json` that equals the detected default. The `worktrees`, `run` and `agents` keys stay, because they also change the settings of the user.
- `load` merges `commit`, `limits`, `ste`, `roles`, `worktrees`, `run`, `protected`, `agents` and `plugins` deep. Other keys, for example `commands` and `checks`, replace the default.
- `models` sets the models of each tier or role. hk has no default models. At the start of each session, hk finds the models that the agent can use and writes them to `models`. A value that you change stays. A value is a `provider/id`, an id, or a part of an id. hk uses the newest match, then the fallback models of the tier.
- The JSON schema of `harness.json` is in `@eskwisit/core/harness.schema.json`. `hk init` adds this line, and your editor then shows the keys and the errors: `"$schema": "./node_modules/@eskwisit/core/harness.schema.json"`.
- `hk` finds the plugins of the repo. By default, it uses `gate`, `commit`, `kingpin` and `notes`. It also uses each dependency that has `"hk": { "plugin": true }` in its `package.json`. `plugins` in `harness.json` adds plugins. A name that starts with `!` removes that plugin.
- `commit.sign` is `true` by default. Then `hk commit` and `hk run` make only signed commits.
- `roles` in `harness.json` changes a role: its paths, deny paths, tier, commands or lines. For a new role, `does` and `write` are necessary. `hk init` finds the e2e tool, Playwright or Cypress. Then it sets the `e2e` command and the paths of the `e2e-tester` role.
- `deny` of a role has path globs. `hk gate <role>` flags each existing file in `deny` that the role changes. A new file is not flagged.
- `thinking` sets the thinking level of the agents. The tier gives the default: `small` gets `low`, `mid` gets `medium`, `large` gets `high`. `thinking.max` sets the upper limit of the level. hk has no default limit. At the start of a session, hk can write the highest level that the found models accept. Example: `"thinking": { "roles": { "reviewer": "high" } }`. An agent does not use a level above `max`. With `"retry": true`, each new try of an `hk run` worker uses one level more, up to `max`. The subagent files get the level: `effort` for Claude Code, `thinkingLevel` for PI-Desktop and `model_reasoning_effort` for Codex.
- `run` sets the defaults of `hk run`. `parallel` is the maximum number of tickets that run at the same time (default 4). A new ticket starts when a slot is free. `retries` is the number of new tries after a failed gate (default 1). `timeout` is the time limit of a worker in minutes (default 30). The flags of `hk run` change these values.
- `agents` sets the rules of the coding agents. The hooks give them to the agent at the start of each session. They are also in the subagent files and `hk context`. The hooks of each agent apply them before a tool call:
  - `shell.deny` has command patterns. In a pattern, `*` matches all text. The hook stops each command that a pattern matches.
  - `shell.allow` has command patterns. With a list, the hook gets the approval of the user before a command that no pattern matches. The `hk` commands are always permitted.
  - `commit` is `true` by default. With `false`, the hook gets the approval of the user before each `hk commit`.
  - `push` is `true` by default. With `false`, the hook stops each `git push`.
  - `voice` is `normal`, `terse`, `ste`, `mumble` or `ultra`. When the repo has mumble, mumble gives the voice. Else hk adds one rule line.
  - `ask` is `protected` or `destructive`. With `destructive`, the hook also gets the approval of the user before a command that removes data: `rm -r`, `git reset --hard`, `git clean`, a force push and `git checkout --`.
  - `review` has role ids. After `hk run` merges a ticket of one of these roles, it adds a `reviewer` ticket. When the reviewer finds a defect, `hk run` adds one fix ticket for the first role. A fix ticket gets no review.
  - Example: `"agents": { "shell": { "deny": ["curl *"] }, "push": false, "review": ["implementer"] }`.
- `worktrees.exclude` has path globs. `hk run` does not put a ticket with a path in this list in a worktree. The ticket runs alone in the main checkout. With `**`, `hk run` makes no worktree and the hk section tells agents not to make one.
- `worktrees.cleanup` is `true` by default. Then `hk run` removes each worktree after hk merges its ticket. At the end of the run, it removes all its worktrees and its temporary files. With `false`, `hk run` keeps them.

## Contracts

A harness gives one `plugin` object from its `./plugin` export. It can have:

- `id` and `detect`: the name of a built-in plugin and the test that connects it to a stack.
- `rules` and `roles`: the agent rules and the roles of the harness.
- `commands`: the `hk` subcommands of the harness.
- `checks`: the checks that `hk gate` runs.
- `context`: the lines that `hk context` adds.
- `learn`: stores the lesson of a worker, a trap and its fix.

To add a harness to a repo, make a package with `"hk": { "plugin": true }` and a `./plugin` export. Add it to the dependencies. A pnpm workspace package works: `"@app/harness": "workspace:*"`.

`core` also gives the `Check`, `Finding` and `Proof` types, and the git helpers.

## License

MIT
