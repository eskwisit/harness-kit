# Processes

## Gate in the background

Run a gate in the background with `hk gate <role> --background`. The command prints an id. Then run `hk gate --wait <id>`. Each call returns in 1 minute or less. Exit code 75 means that the gate is not finished. Call `hk gate --wait <id>` again.

## One gate at a time

- Each repo runs one gate at a time. A lock holds the other gates.
- A waiting gate prints a waiting message each 15 seconds.
- A waiting gate uses a passing result for the same tree. It does not run the checks again.

## Steps and timeout

- Each step runs in its own process group.
- When a step times out, hk kills the whole group. The default timeout is 10 minutes.
- hk prints a heartbeat line each 30 seconds while a step runs.

## Show and stop processes

- `hk ps` lists the hk processes of this repo.
- `hk ps --kill <pid>` stops one of these processes.
- Each command works only on hk processes of this repo.

## Scope of the commands

- A profile command can contain `{scope}`. The gate replaces it before it runs the command.
- For a role gate, `{scope}` becomes `--files=<list>`. The list holds the changed files of the role, with commas between them.
- A file name with a comma is not in the list. The gate tells you which files it left out.
- For `hk gate all`, `{scope}` becomes `--base=<git ref>`.
- `{base}` becomes the git ref to compare with, in all gates.
- A role gate with no changed files skips the lint, test and build steps. The proof is ok.

## Fast gate

- `hk gate <role> --fast` runs the checks of hk, then the `format`, `style` and `lint` commands on the changed files. The lint step includes the typecheck.
- The fast gate does not run the `test` and `build` commands.
- `--fast` has no effect on `hk gate all`.
- The proof records that the gate ran in fast mode.

## Who runs the full gate

- Each subagent runs `hk gate <role> --fast` before it stops. This gate checks only the changed files of the subagent.
- The coordinator runs `hk gate all` one time, after all subagents end.
- When the full gate fails, the coordinator sends the gate output to the subagent that changed the failing files. If no subagent changed them, the coordinator sends the gate output to a new hk-implementer. Then the coordinator runs `hk gate all` again.
- After 2 failed loops, the coordinator tells the user.
