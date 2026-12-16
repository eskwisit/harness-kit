# @eskwisit/notes

A tree of gotchas for agents. A gotcha is one trap in the repo and its fix. The tree follows the folders of the repo, with one file for each type of file.

## Install

```sh
pnpm add -D @eskwisit/core @eskwisit/notes
```

## The tree

- A gotcha for `libs/ui/button.ts` goes to `.agents/notes/libs/ui/ts.md`.
- The type is `spec` for a test file, else the file extension. `any.md` holds the gotchas for all types.
- Each line is `- <cause> -> <fix> (YYYY-MM-DD)`. A gotcha that came back has `(YYYY-MM-DD, seen <n>)`, with n of 2 or more. A file holds 12 gotchas or fewer.
- Two gotchas have the same cause when the text before `->` is the same. Ignore capital letters and spaces at the ends or in a row. Then no new line is made. The old gotcha moves to the end with the date of today and the newest fix, and its seen count is 1 more.
- When a file is full, the gotcha with the lowest seen count goes out. If some have the same count, the oldest goes out. Thus a trap that comes back stays in the tree.
- `.agents/notes/signatures.json` links the error signature of the gate to a gotcha. Commit it with the notes. Add a link with `--sig`. When the gate shows the same error again, the seen count of the gotcha is 1 more.
- At the start of a session, each gotcha with a seen count of 3 or more is shown (5 lines or fewer). Make it a lint rule or a test, then remove the gotcha.
- For a file, an agent gets the gotchas of each folder above the file. These are the gotchas of the file type and of `any`. Thus an agent reads only the gotchas of its files.
- The agent gets 24 gotchas or fewer. Each round gets the newest gotcha of each folder, the deepest folder first.

## Commands

The commands are `hk notes <subcommand>`. `harness-notes <subcommand>` does the same thing without `hk`.

| Command | Result |
| --- | --- |
| `hk notes add "<cause> -> <fix>" --path <file or folder> [--type <type>] [--sig <signature>]` | Adds a gotcha to the tree. |
| `hk notes context <paths> [--limit <n>]` | Shows the gotchas for these files. |
| `hk notes ls` | Shows all the gotchas. |
| `hk notes rm <file> "<words>"` | Removes the gotchas of the file that contain the words. |
| `hk notes promote` | Shows the gotchas with a seen count of 3 or more. |
| `hk notes migrate` | Moves the notes of the old format and the sections of `MEMORY.md` into the tree. |

## The repo teaches the agents

- `hk run` gives each worker the gotchas of its ticket paths.
- When the gate stops a worker, and the worker corrects the problem, the worker writes `GOTCHA: <cause> -> <fix>`. Then `hk run` adds the gotcha to the tree, in the common folder of the changed files.
- Thus the tree learns with the repo. Commit the new gotchas with the work.

## With the other harnesses

- `hk context` adds the gotchas of the paths.
- `hk gate` runs the `notes` check: the file name, the form of each line and the number of gotchas.

## License

MIT
