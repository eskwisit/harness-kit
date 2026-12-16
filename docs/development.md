# Development

## Structure

- `core` gives the profile, git and jj, the `hk` CLI and the contracts: `Command`, `Check`, `Plugin` and `Proof`. `ste` is a library: the dictionary and the prose check.
- Each harness (`gate`, `commit`, `notes`, `kingpin`, `mumble`, `ast`) imports only `core` and `ste`. A harness does not import a different harness. The test in `tools/test/layers.test.ts` makes sure of this.
- `core` and `ste` are peer dependencies. Each harness gives one plugin: its commands, its gate checks and its context lines.

## Git and jj

When `jj` is installed, the hooks make the repo a colocated jj repo at the start of a session. Then hk uses jj. Else it uses git. The hooks do not start jj in a linked worktree or during a merge or a rebase.

- `hk commit` runs `jj commit` with the given paths. The subject check stays the same.
- `hk run` puts each ticket in one jj change, with the ticket id in the description. Then it starts a new empty change for your work.
- Each worker and each session works in a jj workspace, because each one needs its own folder. A workspace starts on a frozen copy of your working change. Your uncommitted work is in it. hk moves a finished change into your working change with `jj squash`. If the change cannot go in, your files stay clean. hk keeps the change apart. It adds a merger ticket for it. Without jj, the workers stay in git worktrees.
- A worktree does not install packages. It links the `node_modules` folders of the main checkout. The workspace packages link to the sources of the worktree.
- After a jj operation, git HEAD is not on a branch. After `hk commit`, `hk commit describe` and `hk run`, hk moves the nearest bookmark to `@-` and puts git back on that branch. When two bookmarks are nearest, HEAD stays off the branches.
- At the start of a session, the hooks do the same step when git HEAD is not on a branch. A `jj new` moves `@-` and HEAD goes off the branch again.
- jj does not run git hooks.

## Build and release

- Nx runs the targets `build`, `typecheck`, `lint` and `test` of each package, in the sequence of the dependencies, with a cache. `lint` runs ESLint with the root `eslint.config.js`.
- `.github/workflows/pipeline.yml` runs four steps, one after the other:
  1. `verify`: lint, typecheck, test and build of the changed packages, then `hk gate all`. It runs on each push to `main` and on each pull request.
  2. `versions`: on `main` only, it finds the versions that npm does not have.
  3. `publish`: it publishes these versions to npm through OIDC (trusted publishing), without an npm token.
  4. `release`: it makes one GitHub release. The release has the text of `CHANGELOG.md` and the npm package file of each published package. It also has a PI-Desktop plugin file for each package with a desktop bundle.
- To release, run `pnpm release`, then `git push origin main`. The pipeline publishes the new versions and makes the GitHub release with its tag. `pnpm release` runs `tools/release/release.ts`. The script calls the Nx release API: first the versions, then the changelog with `replaceExistingContents`. Then it runs `hk commit` with the changelog and the package files. Nx does not make the commit or the tag. It sets the versions from the commit types. All packages get one version. Use `pnpm release patch` to give a patch version, or `pnpm release <x.y.z>` to give an exact version. Use `--dry-run` to see the changes. Each release replaces the text of `CHANGELOG.md`: the file has only the newest release.

