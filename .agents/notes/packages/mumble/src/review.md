# Gotchas for review files in packages/mumble/src

- store prunes and writes .gitignore through a symlinked .hk or .hk/mumble (a repo can commit .hk/mumble pointing to its parent), so prune deletes every entry older than 7 days outside the mumble folder -> lstat .hk and .hk/mumble and fall back to tmpdir when either is a symlink or realpath leaves cwd; prune only lstat directories whose names match the session folder pattern (2026-12-18)
