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
| `voice` | `normal` | With `terse`, the agents write short replies. |
| `ask` | `protected` | With `destructive`, the hook also gets the approval of the user before a command that removes data. |
| `review` | `[]` | `hk run` adds a `reviewer` ticket after each landed ticket of these roles, and one fix ticket when the reviewer finds a defect. |

`run` sets the defaults of `hk run`: `parallel`, `retries` and `timeout`. `thinking.retry` gives one more thinking level to each new try of a worker.

In Codex, a hook cannot get the approval of the user. For a command that needs the approval of the user, the agent runs `hk approve --command "<command>"` first. Then the agent can run that command one time.
