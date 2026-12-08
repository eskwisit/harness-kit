# @eskwisit/commit

The commit rules of the harnesses. An agent makes a commit only through `hk commit`.

## Install

```sh
pnpm add -D @eskwisit/core @eskwisit/ste @eskwisit/commit
```

## Commands

| Command | Result |
| --- | --- |
| `hk commit -m "<subject>" -- <paths>` | Checks the subject, then makes one commit with only these paths. |
| `hk commit check <file>` | Checks the subject in the file. Use it in the `commit-msg` hook. |
| `hk commit plan` | Shows the changed files in groups, one group for each scope. |

## Subject rules

- The format is `<type>(<scope>): <summary>`. Add `!` after the scope for a change that breaks an API.
- The type and the scope must be in the lists of the profile.
- Write one line of 72 characters or fewer. Do not add a body.
- Start the summary with a lowercase letter. Use the imperative. Do not put a period at the end.
- Write the summary in ASD-STE100.
- Do not write the name of an AI tool, and do not write that an AI wrote the change.

## Signed commits

- `hk commit` signs each commit with your gpg key. If git cannot sign, `hk commit` stops and makes no commit.
- Set the key in git: `user.signingkey`, and `gpg.program` if gpg is not in the PATH.
- To make commits without a signature, set `"commit": { "sign": false }` in `harness.json`.

## Git and jj

With `"vcs": "jj"` in `harness.json`, `hk commit` runs `jj commit` with the paths. The checks stay the same. jj signs with the name, the email, `gpg.program` and the key of git.

## License

MIT
