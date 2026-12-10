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
| `@eskwisit/ast` | Optional. The checks on the syntax tree of the code. Its `bypass` check replaces the `bypass` check of the gate. |
| `@eskwisit/ste` | The ASD-STE100 dictionary (Issue 9) and the prose check. |
| `@eskwisit/mumble` | The agent voice, the voice check and shrunk tool output. |

## Structure

- `core` gives the profile, git and jj, the `hk` CLI and the contracts: `Command`, `Check`, `Plugin` and `Proof`. `ste` is a library: the dictionary and the prose check.
- Each harness (`gate`, `commit`, `notes`, `superagent`, `mumble`, `ast`) imports only `core` and `ste`. A harness does not import a different harness. The test in `tools/test/layers.test.ts` makes sure of this.
- `core` and `ste` are peer dependencies. Each harness gives one `plugin`: its commands, its gate checks and its context lines. `hk` uses the plugins that `plugins` in `harness.json` names. By default, `hk` uses `gate`, `commit`, `superagent` and `notes`. It also uses each installed harness that has `"hk": { "plugin": true }`, for example `ast`.
- `superagent` runs `hk gate --json` to get each proof. Thus `hk run` works only when `@eskwisit/gate` is installed.

## Use in a repo

1. Install: `pnpm add -D @eskwisit/core @eskwisit/gate @eskwisit/commit @eskwisit/superagent @eskwisit/notes`. For the AST checks, also add `@eskwisit/ast`.
2. Install the `hk` agent plugin, then start a session. No other command is necessary.
3. In the `commit-msg` hook, run: `pnpm hk commit check "$1"`.
4. In CI, run: `pnpm hk sync --check` and `pnpm hk gate`.

At the start of each session, the hooks find the stack, the plugins and the roles of the repo. Then they write these files:

- `AGENTS.md` gets the hk section, and `CLAUDE.md` gets the line `@AGENTS.md`. Your own text stays.
- `.claude/agents/hk-<role>.md`: one subagent for each role.

The hooks also move the notes of the old format into the gotcha tree. The gate accepts these changes. An agent without the hooks: run `pnpm hk sync` one time. To freeze the values that `hk` finds, run `pnpm hk init`.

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

When `jj` is installed, the hooks make the repo a colocated jj repo at the start of a session. Then hk uses jj. Else it uses git. The hooks do not start jj in a linked worktree or during a merge or a rebase.

- `hk commit` runs `jj commit` with the given paths. The subject check stays the same.
- `hk run` puts each ticket in one jj change, with the ticket id in the description. Then it starts a new empty change for your work.
- The workers stay in git worktrees, because each worker must have its own folder. Bookmarks do not give a folder.
- A worktree does not install packages. It links the `node_modules` folders of the main checkout. The workspace packages link to the sources of the worktree.
- jj does not run git hooks. Before you push, move the bookmark: `jj bookmark set main -r @-`.

## Build and release

- Nx runs the targets `build`, `typecheck` and `test` of each package, in the sequence of the dependencies, with a cache.
- `.github/workflows/pipeline.yml` runs four steps, one after the other:
  1. `verify`: typecheck, test and build of the changed packages, then `hk gate all`. It runs on each push to `main` and on each pull request.
  2. `versions`: on `main` only, it finds the versions that npm does not have.
  3. `publish`: it publishes these versions to npm through OIDC (trusted publishing), without an npm token. Then it publishes them to GitHub Packages, at `npm.pkg.github.com`, without provenance.
  4. `release`: it makes one GitHub release. The release has the newest entry of `CHANGELOG.md` and the npm package file of each published package. It also has a PI-Desktop plugin file for each package with a desktop bundle.
- To release, run `pnpm release`, then `git push origin main --tags`. The release sets the versions from the commit types. All packages get one version. Use `pnpm release --bump patch` to give a patch version, or `--bump <x.y.z>` to give an exact version.

## Agent plugins

The plugins are `hk` (from `@eskwisit/gate`) and `mumble`. The `hk` plugin does nothing in a repo without `node_modules/.bin/hk`. Thus, first do the steps of "Use in a repo".

- Claude Code: run `claude plugin marketplace add eskwisit/harness-kit`. Then run `claude plugin install hk@harness-kit` and `claude plugin install mumble@harness-kit`. The marketplace gets the plugins from npm.
- pi: `pi install npm:@eskwisit/gate` and `pi install npm:@eskwisit/mumble`.
- PI-Desktop: download `eskwisit.hk-<version>.piplug` and `eskwisit.mumble-<version>.piplug` from the latest GitHub release. Open the plugins page and install each file. Then give the `agent.extension` permission to each plugin.

## License

MIT
