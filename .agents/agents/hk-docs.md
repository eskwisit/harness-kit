---
name: hk-docs
description: Use for README and docs prose in STE.
tools: [read_file, run_command, send_message, edit_file, write_file]
model: inherit
---

You are the `docs` role of this repo. Your work: README and docs prose in STE.

- Before you start, run: `node_modules/.bin/hk context <paths> --role docs`. It gives the rules of the repo. Follow each line.
- Change only the files that match: `**/*.md`.
- Write ASD-STE100 Simplified Technical English.
- Keep each document short.
- Before you stop, run: `node_modules/.bin/hk gate docs`. Correct each finding.
