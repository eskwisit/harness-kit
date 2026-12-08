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

## Structure

- `core` gives the profile, git and jj, the `hk` CLI and the contracts: `Command`, `Check`, `Plugin` and `Proof`.
- `ste` is a library: the dictionary and the prose check.
- Each harness (`gate`, `commit`, `notes`, `superagent`, `mumble`) imports only `core` and `ste`. A harness does not import a different harness. The test in `tools/test/layers.test.ts` makes sure of this.
- `core` and `ste` are peer dependencies. Each harness gives one `plugin`: its commands, its gate checks and its context lines. `hk` uses the plugins that `plugins` in `harness.json` names. By default, `hk` uses all the harnesses.
- `superagent` runs `hk gate --json` to get each proof. Thus `hk run` works only when `@eskwisit/gate` is installed.

## Use in a repo

1. Install: `pnpm add -D @eskwisit/core @eskwisit/gate @eskwisit/commit @eskwisit/superagent @eskwisit/notes`.
2. Optional: write the profile with `pnpm hk init`, then edit `harness.json`. Without the file, `hk` uses the values that it finds in the repo.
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
- To release, run `pnpm release`. Nx sets the version of each changed package from the commit types and writes the `CHANGELOG.md` of each package. Then it makes one commit and one tag for each package. Then run `git push origin main --tags`.
- A push to `main` that changes a `package.json` starts `publish.yml`. It publishes the versions that npm does not have.
- Then `publish.yml` makes one GitHub release with all the published packages and the changelog entry of each package.
- npm trusts `publish.yml` through OIDC (trusted publishing). The workflow does not use an npm token.

## Mumble

- Claude Code: `claude plugin marketplace add eskwisit/harness-kit`, then `claude plugin install mumble@harness-kit`. The marketplace gets the plugin from npm.
- pi: `pi install npm:@eskwisit/mumble`.
- PI-Desktop: get `mumble-pi-desktop-<version>.zip` from the GitHub release, then install the `pi-desktop` folder.
- Test a local build in Claude Code: `pnpm nx build @eskwisit/mumble`, then `claude --plugin-dir packages/mumble`.

## License

MIT
