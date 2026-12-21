# Development

## Structure

- `core` gives the profile, git, the `hk` CLI and the contracts: `Command`, `Check`, `Plugin` and `Proof`. `ste` is a library: the dictionary and the prose check.
- Each harness (`gate`, `commit`, `notes`, `kingpin`, `mumble`, `ast`) imports only `core` and `ste`. A harness does not import a different harness. The test in `tools/test/layers.test.ts` makes sure of this.
- `core` and `ste` are peer dependencies. Each harness gives one plugin: its commands, its gate checks and its context lines.

## Git

- `hk commit` makes a git commit with the given paths. The subject check stays the same.
- `hk run` puts the commits of each ticket on the branch that the session started from. Each commit keeps its author, date and message.
- Each worker and each session works in a git worktree, because each one needs its own folder.
- A worktree does not install packages. It links the `node_modules` folders of the main checkout. The workspace packages link to the sources of the worktree.

## Build and release

- Nx runs the targets `build`, `typecheck`, `lint` and `test` of each package, in the sequence of the dependencies, with a cache. `lint` runs ESLint with the root `eslint.config.js`.
- `.github/workflows/pipeline.yml` runs four steps, one after the other:
  1. `verify`: lint, typecheck, test and build of the changed packages, then `hk gate all`. It runs on each push to `main` and on each pull request.
  2. `versions`: on `main` only, it finds the versions that npm does not have.
  3. `publish`: it publishes these versions to npm through OIDC (trusted publishing), without an npm token.
  4. `release`: it makes one GitHub release. The release has the text of `CHANGELOG.md` and the npm package file of each published package. It also has a PI-Desktop plugin file for each package with a desktop bundle.
- To release, run `pnpm release`, then `git push origin main`. The pipeline publishes the new versions and makes the GitHub release with its tag. `pnpm release` runs `tools/release/release.ts`. The script calls the Nx release API: first the versions, then the changelog with `replaceExistingContents`. Then it runs `hk commit` with the changelog and the package files. Nx does not make the commit or the tag. It sets the versions from the commit types. All packages get one version. Use `pnpm release patch` to give a patch version, or `pnpm release <x.y.z>` to give an exact version. Use `--dry-run` to see the changes. Each release replaces the text of `CHANGELOG.md`: the file has only the newest release.

