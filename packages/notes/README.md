# @eskwisit/notes

Micro-notes for agents. A note keeps one trap or one decision in the repo, near the paths that it is about.

## Install

```sh
pnpm add -D @eskwisit/core @eskwisit/notes
```

## Commands

The commands are `hk notes <subcommand>`. `harness-notes <subcommand>` does the same thing without `hk`.

| Command | Result |
| --- | --- |
| `hk notes init` | Makes `.agents/notes/gotchas` and `.agents/notes/decisions`. |
| `hk notes add gotcha "<title>" --paths "<globs>" --body "<text>"` | Writes a note about a trap. |
| `hk notes add decision "<title>" --paths "<globs>" --body "<text>"` | Writes a note about a decision. |
| `hk notes context <paths>` | Shows the active notes for these paths. |
| `hk notes ls` | Shows all the notes. |
| `hk notes retire <slug> [--by <slug>]` | Marks a note as expired. |
| `hk notes migrate` | Makes decision notes from the sections of `MEMORY.md`. |

## With the other harnesses

- `hk context` adds the notes of the paths.
- `hk run` gives the notes of the ticket paths to each worker.
- `hk gate` runs the `notes` check. It checks the folder, the header and the length of each changed file in `.agents/notes`.

## License

MIT
