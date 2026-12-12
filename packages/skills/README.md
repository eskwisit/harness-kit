# @eskwisit/skills

Moves the deterministic parts of a markdown agent skill into a harness file. The code applies these parts, not the model. The skill keeps only the prose.

## Install

```sh
pnpm add -D @eskwisit/core @eskwisit/skills
```

## The skill files

`hk` finds each skill in one of these paths:

- `.claude/skills/<name>/SKILL.md`
- `.agents/skills/<name>/SKILL.md`
- `.pi/skills/<name>/SKILL.md`
- `skills/<name>/SKILL.md`

## The harness file

`hk skills migrate` writes a `harness.json` in the folder of each SKILL.md. The file has these keys:

| Key | Content |
| --- | --- |
| `name` | The name of the skill. |
| `description` | The description of the skill. |
| `globs` | The paths and globs in backticks. |
| `rules` | Each line that starts with Do not, `Never`, Always, Must, Use, Prefer, `Avoid` or Only. |
| `steps` | Each line of a `sh`, `bash` or `shell` fenced block. |
| `forbid` | A pattern and a message. Each one comes from a rule such as "Do not use `X`". |

## The trimmed skill

Migrate cuts the SKILL.md. The file keeps the YAML metadata block, the title, the description and the prose. It adds one line. The line names `harness.json` and `hk skills run <name>`.

Migrate runs again with the same result. If a `harness.json` is there before, migrate merges the new values into it.

## Commands

The commands are `hk skills <subcommand>`.

| Command | Result |
| --- | --- |
| `hk skills ls` | Shows the skills that hk finds. |
| `hk skills migrate [names] [--dry-run]` | Writes the harness files and cuts the SKILL.md files. `--dry-run` writes no file. |
| `hk skills run <name> [--dry-run]` | Runs the steps in sequence. It stops at the first error. `--dry-run` runs no step. |
| `hk skills check` | Checks the harness files and the SKILL.md files. |

## With the other harnesses

- `hk context` gives the rules of each skill with globs that match the paths.
- `hk gate` runs the `skills` check. It reports these problems:
  - a `harness.json` that is not correct;
  - a SKILL.md with steps or rules that are not migrated;
  - a forbidden pattern in a changed file that matches the globs. The finding gives the line.

## License

MIT
