# @eskwisit/superagent

Tickets for agents. Each worker does one ticket in its own git worktree. The gate must accept the work before it goes into the main checkout.

## Install

```sh
pnpm add -D @eskwisit/core @eskwisit/gate @eskwisit/notes @eskwisit/superagent
```

`hk run` uses `@eskwisit/gate` to get each proof. `@eskwisit/notes` is optional.

## Commands

| Command | Result |
| --- | --- |
| `hk plan "<request>"` | An agent divides the request into tickets. Each ticket has a role, a goal and paths. |
| `hk ticket add --role <role> --goal "<goal>" --paths <globs>` | Adds one ticket. |
| `hk ticket ls`, `hk ticket show <id>`, `hk ticket reset <id>` | Shows, or starts again, the tickets. |
| `hk run` | Runs the tickets that do not wait for other tickets. |

`hk run` flags: `--host claude` or `pi`, `--parallel <n>` (default 4), `--retries <n>` (default 1), `--timeout <minutes>` (default 30).

## How `hk run` works

1. Tickets with paths that overlap run one after the other. The other tickets run in parallel.
2. Each worker gets its own worktree. The worktree links the `node_modules` folders, thus it does not install packages.
3. A writer must change files, and `hk gate` must accept the ticket paths. If the gate does not accept them, the worker gets the output and tries again.
4. A reader must not change files. Each fact in its report must give a file and a line.
5. The work of each accepted ticket goes into the main checkout. Then the gate runs on all the changes.

## Models

- Each role has a tier: `small`, `mid` or `large`. The family of a model gives its tier, for example `haiku`, `sonnet` and `opus`, or `flash-lite`, `flash` and `pro`.
- With `--host pi`, the worker gets the newest model of the tier from `pi --list-models`. The default provider of pi comes first.
- With `--host claude`, the worker gets the family name. Claude then uses the newest model of the family.
- To set a model, use `"models"` in `harness.json`. The key is a role id or a tier. The value is a family or an exact `provider/id`. Example: `"models": { "large": "fable", "explorer": "google/gemini-3.8-flash" }`.

With `"vcs": "jj"`, each ticket goes into one jj change.

## License

MIT
