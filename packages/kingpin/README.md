# @eskwisit/kingpin

Tickets for agents. Each worker does one ticket in its own git worktree. The gate must accept the work before it goes into the main checkout.

## Install

```sh
pnpm add -D @eskwisit/core @eskwisit/gate @eskwisit/notes @eskwisit/kingpin
```

`hk run` uses `@eskwisit/gate` to get each proof. `@eskwisit/notes` is optional.

## Commands

| Command | Result |
| --- | --- |
| `hk brief "<request>"` | Three agents give solutions and critiques. A judge writes a brief to `.git/hk/briefs/`. |
| `hk plan "<request>"`, `hk plan --brief <file>` | An agent divides the request into draft tickets. Each ticket has a role, a goal and paths. |
| `hk ticket ok [<id>...]` | Changes the draft tickets to `todo`. The gate gets the OK of the user first. |
| `hk ticket add --role <role> --goal "<goal>" --paths <globs>` | Adds one ticket. |
| `hk ticket ls`, `hk ticket show <id>`, `hk ticket reset <id>` | Shows, or starts again, the tickets. |
| `hk ticket cancel <id>` | Stops the ticket. A running worker stops in about 1 second. Its worktree stays. |
| `hk run` | Runs the `todo` tickets that do not wait for other tickets. Draft and cancelled tickets stay. |
| `hk run --background` | Starts the run as a job and gives a job id. When a run is active, it shows that job id. |
| `hk run --wait [id]` | Waits at most 40 seconds for the run job, and shows the new log lines. Exit 75 means that the run continues. At the end, the exit code is the exit code of the run. Without an id, it waits for the last run job of the repo. |

`hk run` flags: `--host claude` or `pi`, `--parallel <n>` (default 4), `--retries <n>` (default 1), `--timeout <minutes>` (default 60). `run` in `harness.json` changes these defaults.  An agent starts the run with `hk run --background`, then runs `hk run --wait` until it ends. Each call returns in 1 minute or less.

## How `hk run` works

1. Tickets with paths that overlap run one after the other. The other tickets run in parallel.
2. Each worker gets its own worktree. The worktree links the `node_modules` folders, thus it does not install packages.
3. A writer must change files, and `hk gate <role> --fast` must accept the ticket paths. If the gate does not accept them, the worker gets the output and tries again. Each ticket is proved with the fast gate.
4. A reader must not change files. Each fact in its report must give a file and a line.
5. The work of each accepted ticket goes into the main checkout.
6. When no ticket runs and none can start, the wave ends. `hk run` then runs `gate all --base` one time for the wave. It does not run it after each ticket.
7. When the merge gate fails, hk finds the failing files. Each file goes to the ticket that changed it, or to a ticket in the same package folder.
8. hk queues a fix ticket for that ticket's role, with the gate output. If no ticket matches, hk queues an implementer ticket. Then the merge gate runs again.
9. hk makes at most 2 fix tickets for a wave. After that, the tickets fail.
10. `hk run` shows one line when each worker starts, tries again or stops. `hk agents` shows all the workers.
11. With `agents.review` in `harness.json`, a landed ticket of a role in the list gets a `reviewer` ticket. The reviewer writes one `DEFECT:` line for each defect. Each defect goes into one fix ticket for the first role. A fix ticket gets no review.

## Isolated workers

- A worker gets only the context of its ticket. This is the goal, the rules of its role for the ticket paths and the gotchas of these paths.
- A worker does not read `AGENTS.md`, `CLAUDE.md`, your configuration, your plugins or your MCP servers.
- A worker gets only the tools of its role. A reader gets the read tools. A writer also gets the edit tools.
- With Claude Code, the tools of a role make each request approximately 9000 tokens smaller.
- The context of a worker stops when the worker stops. The worker has no saved session. Its worktree goes away when its work is in the main checkout.
- When the gate stops a writer and the writer corrects the problem, it writes `GOTCHA: <cause> -> <fix>`. `hk run` adds this lesson to the gotcha tree of `@eskwisit/notes`. The next workers on these paths get it.

## Models

- Each role has a tier: `small`, `mid` or `large`. kingpin finds the tier of a model from the models of the user. It has no list of model names.
- The models of the user come from `pi --list-models`. The price and the release date come from `~/.pi/agent/models-store.json`, the file in `HK_MODELS_DATA`, and the `models.dev` data of PI-Desktop.
- The prices make three bands of equal size. The cheapest band is `small`. The most expensive band is `large`. A model without a price has no tier.
- A role gets at most 4 models of its tier. The newest model is first. The default provider of pi comes first, then the providers change one after the other. Thus a fallback model is on a different provider when possible.
- With `--host claude`, a worker gets only the models of the `anthropic` provider. Without a model, the agent CLI uses its default model.
- When a model hits a rate limit or gives a model error, the worker starts again with the next model. `hk agents` shows the change. The next tickets of the run start with the model that worked.
- The tier also gives the thinking level: `small` gets `low`, `mid` gets `medium`, `large` gets `high`. There is no default maximum. At the start of a session, hk writes the highest level that the PI-Desktop models accept to `thinking.max` in `harness.json`. Change it there. With `"thinking": { "retry": true }`, each new try uses one level more. Claude gets `--effort`, pi gets `--thinking`.
- To set the models, use `"models"` in `harness.json`. The key is a role id or a tier. The value is one model or a list of models, best first. A model is an exact `provider/id`, an exact id, or a part of an id between dashes. These models come before the models that kingpin finds. kingpin has no default models. At the start of each session, kingpin reads the models that PI-Desktop gives to subagents. These are the models of an enabled provider with `availableForSubagents`. Then hk writes the models of each tier to `models` in `harness.json` and records the approval of this change. A value that you change stays. Without PI-Desktop models, hk writes nothing and each agent uses its own model.
- `hk sync` and the start of each session write one PI-Desktop subagent file for each role in `~/.agents/subagents`. They remove the hk subagent files of roles that the repo does not have. A PI-Desktop file gets only models that PI-Desktop gives. The file has the first model in `model` and the next models in `fallbackModels`. The `.claude/agents` files of the repo get a model only from the `models` entry of the role.

## Messages between sessions

Sessions in the worktrees of one repo share a message bus. The name of a session is `HK_SESSION`, else its branch.

| Command | Result |
| --- | --- |
| `hk bus post <name> "<text>"` | Sends a message to one session. Use `all` to send it to all the other sessions. |
| `hk bus read`, `hk bus who`, `hk bus me` | Shows the new messages, the session names or the name of this session. |

- The `hk` plugin of `@eskwisit/gate` gives the new messages to Claude Code at each tool, request and stop.
- Each time, the plugin gives at most 1200 characters, approximately 300 tokens. The remaining messages come the next time.
- A session that waits for the user gets its messages only at the next request of the user.
- Use the bus for contracts, blockers and gotchas between parallel sessions. For short tasks, isolated workers cost less.

## License

MIT
