# Agent rules

The `agents` block of `harness.json` sets the rules of the coding agents. The rules apply in each agent: Claude Code, pi, PI-Desktop, Codex, Cursor and Antigravity. The hooks give them to the agent at the start of each session. They are also in the subagent files and in the output of `hk context`. The hooks apply them before each tool call.

```json
{
  "agents": {
    "shell": { "allow": ["git status", "pnpm nx *"], "deny": ["curl *"] },
    "commit": true,
    "push": false,
    "voice": "terse",
    "ask": "destructive",
    "review": ["implementer"]
  }
}
```

| Key | Default | Result |
| --- | --- | --- |
| `shell.deny` | `[]` | The hook stops a command that a pattern matches. `*` matches all text. |
| `shell.allow` | `[]` | When not empty, the hook gets the approval of the user before a command that no pattern matches. The `hk` commands are always permitted. |
| `commit` | `true` | With `false`, the hook gets the approval of the user before each `hk commit`. |
| `push` | `true` | With `false`, the hook stops each push. |
| `voice` | `normal` | `terse`, `ste`, `mumble` or `ultra`. When the repo has mumble, mumble gives the voice. Else hk adds one rule line: an STE line for `ste`, a short-reply line for the other voices. |
| `ask` | `protected` | With `destructive`, the hook also gets the approval of the user before a command that removes data. |
| `review` | `[]` | `hk run` adds a `reviewer` ticket after each landed ticket of these roles, and one fix ticket when the reviewer finds a defect. |

`run` sets the defaults of `hk run`: `parallel`, `retries` and `timeout`. `thinking.retry` gives one more thinking level to each new try of a worker.

## Settings of each agent

`hk sync` also writes the shell rules into the settings of each agent that has a settings file in the repo. `harness.json` stays the source. Do not change these entries by hand.

`hk sync` always adds `allow` entries for the hk commands to these files: `pnpm hk`, `pnpm exec hk` and `hk`, each alone and with ` *`. Thus the agent runs an hk command without an approval prompt. Run `pnpm hk sync` after you install or update hk. These entries are not part of `shell.allow`, so they do not cause approval prompts for other commands. `hk approve` is different. `hk sync` adds its three forms to the `ask` list of Claude Code and as a `prompt` rule of Codex. Cursor has no `ask` list, so the hook of Cursor gets the approval of the user. Thus the agent cannot run `hk approve` without the user.

The hk hook runs commands in the hk sessions folder `<main checkout>/.hk-sessions`. This folder is not in the Claude project folder, thus Claude must get an approval. To prevent this, `hk sync` adds this folder to `permissions.additionalDirectories` in `.claude/settings.local.json`. On macOS, it also adds the realpath of the folder. The paths are different on each machine, thus hk writes them only to the local settings file, not to `.claude/settings.json`. If git does not ignore the local settings file, hk adds it to `.git/info/exclude`. When Claude runs in a different worktree of the repo, for example `.claude/worktrees/<name>`, hk writes the same entry there. When the sessions are off, hk removes its entries. `hk sync --check` does not examine this file. Thus Claude can read and write files in each hk session checkout of the repo without a prompt. Codex and Cursor get no entry: Codex can read all of the disk by default, and Cursor has no equivalent setting.

| Agent | File | Entries |
| --- | --- | --- |
| Claude Code | `.claude/settings.json` | `permissions.allow`, `deny` and `ask`, for example `Bash(pnpm add *)` |
| Codex | `.codex/rules/hk.rules` | `prefix_rule` with `allow`, `forbidden` or `prompt` |
| Cursor | `.cursor/cli.json` | `permissions.allow` and `deny`, for example `Shell(pnpm:add *)` |
| Antigravity, pi, PI-Desktop | none | The hooks apply the rules. |

In these files, hk also lets the agent run some commands without a question to the user. The commands are: hk, the commands of harness.json and the scripts of the package manager. Also, git commands that do not remove data are listed (for example `git status`, `git diff`, `git add`). The hooks do not use this list.

The entries of the user stay in these files. A record in `.git/hk` tells which entries hk wrote, so `hk sync` removes the old entries of hk. A Codex rule matches the start of a command, so a pattern with `*` before its last word gets no Codex rule. Cursor has no `ask` list, so the hooks of Cursor get the approval of the user.

In Codex, a hook cannot get the approval of the user. For a command that needs the approval of the user, the agent runs `hk approve --command "<command>"` first. Then the agent can run that command one time.
