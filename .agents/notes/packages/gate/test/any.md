# Gotchas for all files in packages/gate/test

- agents-contract hook tests ran as concurrent async spawns and timed out after 60 s under nx load -> keep the hook spawns serial with spawnSync (2026-12-22)
