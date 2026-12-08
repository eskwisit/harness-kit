# harness-kit

Small, deterministic harnesses for AI agents. They work in Claude Code, pi and PI-Desktop.

## Packages

| Package | Use |
| --- | --- |
| `@eskwisit/core` | The core: repo profile, git, rules, roles, context and the `hk` CLI. |
| `@eskwisit/gate` | The checks and the gate: `hk gate`, `hk ste`. |
| `@eskwisit/commit` | The commit rules: `hk commit`. |
| `@eskwisit/superagent` | Tickets, workers and proofs: `hk plan`, `hk run`, `hk ticket`. |
| `@eskwisit/notes` | Micro-notes in `.agents/notes`: `hk notes`, `harness-notes`. |
| `@eskwisit/ste` | The ASD-STE100 dictionary (Issue 9) and the prose check. |
| `@eskwisit/mumble` | The agent voice, the voice check and shrunk tool output. |

## Use in a repo

1. Install: `pnpm add -D @eskwisit/core @eskwisit/gate @eskwisit/commit @eskwisit/superagent @eskwisit/notes`.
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

## Git and jj

The default is git. To use jj for the history, set `"vcs": "jj"` in `harness.json` and run `jj git init --colocate` one time.

- `hk commit` runs `jj commit` with the given paths. The subject check stays the same.
- `hk run` puts each ticket in one jj change, with the ticket id in the description. Then it starts a new empty change for your work.
- The workers stay in git worktrees, because each worker must have its own folder. Bookmarks do not give a folder.
- A worktree does not install packages. It links the `node_modules` folders of the main checkout. The workspace packages link to the sources of the worktree.
- jj does not run git hooks. Before you push, move the bookmark: `jj bookmark set main -r @-`.

## Build and release

- Nx runs the targets `build`, `typecheck` and `test` of each package, in the sequence of the dependencies, with a cache.
- `build` writes the declarations with `tsc`, then esbuild bundles each entry of `exports` and `bin` to JavaScript in `dist`.
- Run all: `pnpm nx run-many -t typecheck test build`. Run only the changed packages: `pnpm nx affected -t typecheck test build`.
- CI runs `.github/workflows/ci.yml` on each push to `main` and on each pull request.
- To release, increase the versions, then push a tag `v<version>`. The workflow `publish.yml` publishes the new versions to npm.
- npm trusts `publish.yml` through OIDC (trusted publishing). The workflow does not use an npm token.

## Mumble

- Claude Code: `claude plugin marketplace add eskwisit/harness-kit`, then `claude plugin install mumble@harness-kit`. The marketplace gets the plugin from npm.
- pi: `pi install npm:@eskwisit/mumble`.
- PI-Desktop: get `mumble-pi-desktop-<version>.zip` from the GitHub release, then install the `pi-desktop` folder.
- Test a local build in Claude Code: `pnpm nx build @eskwisit/mumble`, then `claude --plugin-dir packages/mumble`.

## License

MIT
