# Gotchas for ts files in packages/core/src

- The gate rejects JSDoc on interface fields -> put field docs in the interface JSDoc (2026-12-11)
- The test in claude-hook.test.ts wants the Claude subagent files right after CLAUDE.md -> return the subagent files before the hook files in agentFiles (2026-12-11)
