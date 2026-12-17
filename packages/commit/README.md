# @eskwisit/commit

The commit rules of the harnesses. An agent makes a commit only through `hk commit`.

## Install

```sh
pnpm add -D @eskwisit/core @eskwisit/ste @eskwisit/commit
```

## Commands

| Command | Result |
| --- | --- |
| `hk commit -m "<subject>" -- <paths>` | Checks the subject, then makes one commit with only these paths. If the paths are in more than one scope group, it makes one commit for each group, in the `commit.order` sequence. Each commit has the scope of its group (only if the scope list has it) and the same summary. The type is `test` for test files only and `docs` for Markdown files only. In a session checkout, hk then puts the commits on the branch where the session started. |
| `hk commit describe <rev> -m "<subject>"` | Checks the subject, then gives it to an existing jj commit. jj does not change an immutable commit. |
| `hk commit check <file>` | Checks the subject in the file. hk does not add itself to the git hooks. |
| `hk commit --single -m "<subject>" -- <paths>` | Makes one commit with all the paths, also when they are in more than one scope group. Use it for a release commit. |
| `hk commit plan` | Shows the changed files in groups, one group for each scope, in commit sequence. Set the sequence with `"commit": { "order": ["deps", "data", "*", "app-*"] }`. `*` is the position of the other scopes. |

## Message rules

If the repo has a commitlint config, `hk commit` uses the commitlint of the repo for the format.

It gets the types, the scopes and the header limit from `commitlint --print-config`. Install `@commitlint/cli` in the repo. A commitlint config is a `.commitlintrc*` file, a `commitlint.config.*` file or a `commitlint` key in `package.json`.

If the repo has no commitlint config, these rules apply. They come from the `Conventional Commits` standard and the Angular commit rules:

- The format of the header is `<type>(<scope>): <summary>`. Add `!` after the scope for a change that breaks an API.
- The type and the scope must be in the lists of the profile. The default types are `build`, `chore`, `ci`, `docs`, `feat`, `fix`, `perf`, `refactor`, `revert`, `style` and `test`.
- The header has 72 characters or fewer.
- Start the summary with a lowercase letter. Use the imperative. Do not put a period at the end.
- A body is optional. Put a blank line before it. Each line of the body has 100 characters or fewer.

These rules apply with commitlint and without commitlint:

- Write the summary in ASD-STE100.
- Do not write the name of an AI tool, and do not write that an AI wrote the change.

## Signed commits

- `hk commit` signs each commit with your gpg key. If git cannot sign, `hk commit` stops and makes no commit.
- Set the key in git: `user.signingkey`, and `gpg.program` if gpg is not in the PATH.
- To make commits without a signature, set `"commit": { "sign": false }` in `harness.json`.

## Git and jj

In a colocated jj repo, `hk commit` runs `jj commit` with the paths. The checks stay the same. jj signs with the name, the email, `gpg.program` and the key of git.

## License

MIT
