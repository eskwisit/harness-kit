# @eskwisit/gate

The gate of the harnesses. It finds the problems in the changes of an agent, then runs the lint, test and build commands.

## Install

```sh
pnpm add -D @eskwisit/core @eskwisit/ste @eskwisit/gate typescript@6
```

## Commands

| Command | Result |
| --- | --- |
| `hk gate [<role>]` | Runs the checks on the changes, then the commands of the role. `all` is the default role. |
| `hk gate --json` | Writes the proof as JSON: each step, its result and its output. |
| `hk gate --no-commands` | Runs only the checks. |
| `hk ste <files>` | Checks the prose of the files against ASD-STE100. |
| `hk ste import <pdf>` | Reads the ASD-STE100 PDF and writes the dictionary for your user. |

The gate stops at the first step that fails. The exit code is 0 only when all the steps are correct.

## Checks

The gate checks only the changed files. It compares them with `base` in `harness.json`, or with `origin/main`.

| Check | Finds |
| --- | --- |
| `protected` | A change to a protected file, for example `harness.json` or `AGENTS.md`. |
| `deny` | With a role, a change to an existing file in the `deny` paths of the role. For example, `implementer` must not change an existing template or style. |
| `bypass` | A lint disable, `@ts-ignore`, `.only`, `.skip`, `--no-verify` or an `any` type. |
| `comments` | A new comment in the code. The gate lets you write only a JSDoc on an exported declaration. It checks TypeScript, JavaScript, HTML and CSS files. |
| `docs` | An exported declaration without a correct JSDoc: summary, `@param` and `@returns`. It checks TypeScript and JavaScript files. |
| `limits` | A file or a function that is longer than the limit. |
| `naming` | A file name that is not the kebab-case name of its main export. |
| `ste` | Prose that is not ASD-STE100 in the Markdown files. |

A harness can add more checks. For example, `@eskwisit/notes` adds the `notes` check. A check of a harness replaces the check with the same name. For example, `@eskwisit/ast` replaces `bypass` with a check on the syntax tree. The checks of a harness run without a change to `checks` in `harness.json`. To turn a check off, add `"!<name>"` to `checks`.

## Claude Code plugin

The `hk` plugin makes the rules mandatory in a Claude Code session. Its hooks run `hk hook` from the repo, so the repo profile applies.

```sh
claude plugin marketplace add eskwisit/harness-kit
claude plugin install hk@harness-kit
```

| Hook | Result |
| --- | --- |
| Start of a session | Makes the repo a colocated jj repo when `jj` is installed. Writes `AGENTS.md`, `CLAUDE.md` and the subagent files of the roles. Moves the notes of the old format. |
| Before a tool | Stops a `git commit`, a `jj commit` or `--no-verify`. The agent must use `hk commit`. |
| Before a change | Stops a change to a protected file until the user accepts it. |
| After a tool | Gives the gotchas of the folder of a file, one time for each folder in a session, and the new messages. |
| Before a request | Gives the new messages from other sessions. See `hk bus` in `@eskwisit/superagent`. |
| Before a subagent | Records the subagent in `.git/hk/agents.jsonl` and shows one line: the role, the model and the task. |
| After a subagent | Records the end of the subagent and shows its status. For a subagent in the background, the result of `TaskWait`, `TaskList` or `TaskStop` gives the end. The agents of other sessions also show. |
| Stop | Runs the checks on the changes. On a finding or a new message, the agent must continue, at most 2 times in a turn. |

The Stop checks accept a protected file in these conditions:

- The file had changes before the session started.
- The user accepted the change.
- `hk` wrote the file, and the file has no other change.

The `/hk` command runs `hk` with your words. The hooks do nothing in a repo without `node_modules/.bin/hk`. `harness.json` is not necessary.

## The desktop app and the pi CLI

`bundle/pi-desktop` is a plugin for the desktop app, with the id `eskwisit.hk`. Make a `.piplug` file from it and install that file in the app. The pi CLI uses `bundle/pi-extension.js` from the `pi` key of `package.json`.

The extension does the same work as the hooks. At the end of a turn, it sends the problems of the checks as a new message. The `/hk` command runs `hk` with your words.

## License

MIT
