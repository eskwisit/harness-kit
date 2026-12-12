# harness-kit 🧰

Small, deterministic harnesses for AI coding agents. One `harness.json` gives the same rules, checks, roles and gotchas to six agents.

## 🤝 Agents

| Agent | Connection |
| --- | --- |
| Claude Code | The `hk` and `mumble` plugins. Subagents in `.claude/agents`, settings in `.claude/settings.json`. |
| pi | `pi install npm:@eskwisit/gate` and `pi install npm:@eskwisit/mumble`. |
| PI-Desktop | The `.piplug` files of the latest GitHub release. Give the `agent.extension` permission to each plugin. |
| Codex | `.codex/hooks.json`, `.codex/agents` and `.codex/rules/hk.rules`. |
| Cursor | `.cursor/hooks.json` and `.cursor/cli.json`. |
| Antigravity | `.agents/hooks.json` and `.agents/agents`. |

All six agents run the same hook core through one adapter for each agent. A contract test makes sure that each agent gets the same result. For Claude Code, run `claude plugin marketplace add eskwisit/harness-kit`, then `claude plugin install hk@harness-kit` and `claude plugin install mumble@harness-kit`.

## 📦 Packages

| Package | What it does |
| --- | --- |
| 🧠 `@eskwisit/core` | Finds the stack, the roles and the rules of the repo. Gives the `hk` CLI and the contracts `Command`, `Check`, `Plugin` and `Proof`. |
| 🚦 `@eskwisit/gate` | Runs the checks and the lint, test and build commands of a role. Its hooks stop a bypass and get the approval of the user for a change to a guarded file. |
| ✍️ `@eskwisit/commit` | `hk commit`: one commit with a checked subject. The hook stops a raw `git commit`. |
| 👑 `@eskwisit/kingpin` | `hk plan` and `hk run`: tickets, one worker in each worktree, a proof from the gate, then the merge. |
| 📝 `@eskwisit/notes` | Gotchas in `.agents/notes`. The agent gets the gotchas of a file before it changes that file. |
| 🧩 `@eskwisit/skills` | Moves the deterministic parts of agent skills into `harness.json`. The code applies them, not the model. |
| 🌳 `@eskwisit/ast` | Optional. Checks on the syntax tree of the code. |
| 📖 `@eskwisit/ste` | The ASD-STE100 dictionary (Issue 9) and the prose check. |
| 🗣️ `@eskwisit/mumble` | Optional. A short voice for replies (`ste`, `mumble`, `ultra`) and shorter tool output. |

## 🚀 Use

1. Install: `pnpm add -D @eskwisit/core @eskwisit/gate @eskwisit/commit @eskwisit/kingpin @eskwisit/notes`. Add `@eskwisit/ast` and `@eskwisit/mumble` if you want them.
2. Install the plugins of your agent, then start a session. The hooks find the stack, write the subagent and hook files, and give the rules to the agent.
3. In the `commit-msg` hook, run `pnpm hk commit check "$1"`. In CI, run `pnpm hk sync --check` and `pnpm hk gate`.
4. To freeze the values that hk finds, run `pnpm hk init`. The `agents` block of `harness.json` sets the shell rules, commits, pushes and the voice: see [Agent rules](docs/agent-rules.md).

Each package works alone. The hooks do nothing when the repo has no `node_modules/.bin/hk`. Without `@eskwisit/gate`, `hk run` gets no proof. Without mumble, hk adds one voice line to the rules.

| Command | Result |
| --- | --- |
| `hk context <paths> --role <role>` | The rules, facts and gotchas for these paths and this role. |
| `hk gate [<role>]` | The checks, then the lint, test and build commands of the role. |
| `hk commit -m "<subject>" -- <paths>` | One commit with a checked subject. |
| `hk plan "<request>"` and `hk run` | Tickets from a request, then each ticket in its own worktree with a proof. |
| `hk notes add "<cause> -> <fix>" --path <file>` | A new gotcha. |
| `hk ste <files>` | The STE check of the prose. |

## 🔌 Plugins

Each plugin gives commands, gate checks and context lines. The built-in plugins:

- `nx`, `angular` and `ui` start when hk finds their stack.
- `a11y` and `conventions` start when `plugins` in `harness.json` names them.

To extend hk, publish a package with `"hk": { "plugin": true }` in its `package.json`. hk finds it in the dependencies of the repo. A name with `!` in `plugins` removes a plugin.

## 📊 Benchmarks

Claude Sonnet, 15 runs for each arm, three tasks with traps ([results](tools/bench/results/2026-12-09-13-11-value-traps2.txt), [bench tool](tools/bench/README.md)):

| Arm | Done | Clean | Gate errors | Cost | Input tokens |
| --- | --- | --- | --- | --- | --- |
| No hk | 5/15 | 0% | 2.3 | $0.063 | 95k |
| Rules text only | 15/15 | 33% | 1.3 | $0.064 | |
| hk hooks | 15/15 | 100% | 0 | $0.075 | 138k |
| `hk run` | 12/15 | 100% | 0 | $0.041 | 64k |

- With hk, each result passes the gate. Without hk, each run has 2.3 gate errors that you must then correct.
- `hk run` costs 35% less than no hk and uses 33% fewer input tokens.
- The hooks add 19% cost and 0.1 minutes to each run, but they remove the work to correct the gate errors.
- Voice, 12 runs for each arm ([results](tools/bench/results/2026-12-09-17-47-voice.txt)): `ultra` gives 43% fewer reply words and 19% fewer output tokens. `ste` gives 34% fewer words. All arms did 12 of 12 tasks.
## 🛠️ Development

Nx, ESLint, jj and the release steps: see [Development](docs/development.md).

## License

MIT
