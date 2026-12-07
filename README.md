# harness-kit

Small, deterministic harnesses for AI agents in the cbx repositories. They work in Claude Code, pi and PI-Desktop.

## Packages

| Package | Use |
| --- | --- |
| `@cbx/harness` | The core: repo profile, git, rules, roles, context and the `hk` CLI. |
| `@cbx/gate` | The checks and the gate: `hk gate`, `hk ste`. |
| `@cbx/commit` | The commit rules: `hk commit`. |
| `@cbx/superagent` | Tickets, workers and proofs: `hk plan`, `hk run`, `hk ticket`. |
| `@cbx/harness-notes` | Micro-notes in `.agents/notes`: `hk notes`, `harness-notes`. |
| `@cbx/ste` | The ASD-STE100 dictionary (Issue 9) and the prose check. |
| `@cbx/mumble` | The agent voice, the voice check and shrunk tool output. |

## Use in a repo

1. Install: `pnpm add -D @cbx/harness @cbx/gate @cbx/commit @cbx/superagent @cbx/harness-notes`.
2. Write the profile: `pnpm hk init`. Then edit `harness.json`.
3. Write the agent pointers: `pnpm hk sync`. Make the notes folders: `pnpm hk notes init`.
4. In the `commit-msg` hook, run: `pnpm hk commit check "$1"`.
5. In CI, run: `pnpm hk sync --check` and `pnpm hk gate`.

## Commands

| Command | Result |
| --- | --- |
| `hk context <paths> --role <role>` | The rules and the facts for these paths and this role. |
| `hk gate [<role>]` | The checks, then the lint, test and build commands of the role. |
| `hk commit -m "<subject>" -- <paths>` | One commit with a checked subject. |
| `hk plan "<request>"` | Tickets from a request. |
| `hk run` | Each ticket in its own worktree, with a proof from the gate. |
| `hk ste <files>` | The STE check of the prose. |

## Mumble

- Claude Code: `claude plugin marketplace add <harness-kit>`, then `claude plugin install mumble@harness-kit`.
- pi: `pi install npm:@cbx/mumble`.
- PI-Desktop: install the plugin from `packages/mumble/bundle/pi-desktop`.
