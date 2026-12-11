# ts gotchas in packages/core/src

- the gate rejects JSDoc on interface fields as a comment, and the gate test in claude-hook.test.ts expects the Claude subagent files to come right after CLAUDE.md in the sync order -> put field docs in the interface JSDoc, and return the subagent files before the hook files in agentFiles. (2026-12-11)
