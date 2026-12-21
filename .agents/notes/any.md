# Gotchas for all files in the repo root

- gate test step ran run-many over all projects and hit the 10 min timeout under host load -> use nx affected with {scope} in harness.json commands (2026-12-17, seen 3)
- edit of harness.json without approval -> run hk approve harness.json before the gate (2026-12-17, seen 2)
- dead store before reassign (no-useless-assignment) -> declare the variable where its first value is known (2026-12-17, seen 2)
