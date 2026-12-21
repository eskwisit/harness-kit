# harness-kit

Small, deterministic harnesses for AI coding agents. One `harness.json` gives the same rules, checks, roles and gotchas to six agents.

## Agents

| Agent | Connection |
| --- | --- |
| Claude Code | The `hk` and `mumble` plugins. Subagents in `.claude/agents`, settings in `.claude/settings.json`. |
| pi | `pi install npm:@eskwisit/gate` and `pi install npm:@eskwisit/mumble`. |
| PI-Desktop | The `.piplug` files of the latest GitHub release. Give the `agent.extension` permission to each plugin. |
| Codex | `.codex/hooks.json`, `.codex/agents` and `.codex/rules/hk.rules`. |
| Cursor | `.cursor/hooks.json` and `.cursor/cli.json`. |
| Antigravity | `.agents/hooks.json` and `.agents/agents`. |

All six agents run the same hook core through one adapter for each agent. A contract test makes sure that each agent gets the same result. For Claude Code, run `claude plugin marketplace add eskwisit/harness-kit`, then `claude plugin install hk@harness-kit` and `claude plugin install mumble@harness-kit`.

## Packages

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

## Use

1. Install: `pnpm add -D @eskwisit/core @eskwisit/gate @eskwisit/commit @eskwisit/kingpin @eskwisit/notes`. Add `@eskwisit/ast` and `@eskwisit/mumble` if you want them.
2. Install the plugins of your agent, then start a session. The hooks find the stack, write the subagent and hook files, and give the rules to the agent.
3. In CI, run `pnpm hk sync --check` and `pnpm hk gate`.
4. To change a value that hk finds, add its key to `harness.json`. Run `pnpm hk init` to write a small file with the detected values. A key that is not in the file keeps its detected default. The `agents` block of `harness.json` sets the shell rules, commits, pushes and the voice: see [Agent rules](docs/agent-rules.md).

Each package works alone. The hooks do nothing when the repo has no `node_modules/.bin/hk`. Without `@eskwisit/gate`, `hk run` gets no proof. Without mumble, hk adds one voice line to the rules.

## Commands

| Command | Result |
| --- | --- |
| `hk context <paths> --role <role>` | The rules, facts and gotchas for these paths and this role. |
| `hk gate [<role>]` | The checks, then the lint, test and build commands of the role. |
| `hk commit -m "<subject>" -- <paths>` | One commit with a checked subject. |
| `hk plan "<request>"` and `hk run` | Tickets from a request, then each ticket in its own worktree with a proof. |
| `hk notes add "<cause> -> <fix>" --path <file>` | A new gotcha. |
| `hk ste <files>` | The STE check of the prose. |
| `hk mcp [--json]` | The MCP servers of the coding agents and their roles. |

## Documentation

- [Agent rules](docs/agent-rules.md): the `agents` block of `harness.json`.
- [Plugins, version rules and stack plugins](docs/rules.md)
- [MCP servers](docs/mcp.md): discovery, routing, workers and opt-out.
- [Learning from gate results](docs/learning.md)
- [Sessions and merges](docs/sessions.md)
- [Processes](docs/processes.md): background gates, locks, process groups and `hk ps`.
- [Benchmarks](docs/benchmarks.md)

## Development

Nx, ESLint, jj and the release steps: see [Development](docs/development.md).

## License

MIT
