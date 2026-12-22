# Gotchas for all files in packages/kingpin/src

- file named by topic, not by export -> name file after its main export (landGit -> land-git.ts) (2026-12-21)
- git execFileSync without timeout hung hk run for 1h -> pass gitLimits from @eskwisit/core to each git call (2026-12-22)
