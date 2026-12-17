# Gotchas for ts files in packages/kingpin/src

- Nx 24+ shares cache and task DB of all worktrees in ~/.nx/<workspace id>; NX_CACHE_DIRECTORY, NX_WORKSPACE_DATA_DIRECTORY or cacheDirectory in nx.json turn the sharing off -> do not set them for session worktrees; a sandbox must allow writes to ~/.nx (2026-12-17)
