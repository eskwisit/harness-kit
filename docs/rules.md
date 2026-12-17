# Plugins, version rules and stack plugins

## Plugins

Each plugin gives commands, gate checks and context lines. The built-in plugins:

- `nx`, `angular` and `ui` start when hk finds their stack.
- `a11y` and `conventions` start when `plugins` in `harness.json` names them.
- The stack plugins start when hk finds their package: see [Version rules and stack plugins](#version-rules-and-stack-plugins).

To extend hk, publish a package with `"hk": { "plugin": true }` in its `package.json`. hk finds it in the dependencies of the repo. A name with `!` in `plugins` removes a plugin.

## Version rules and stack plugins

A rule can name a package and a version range. hk checks the version of that package in the repo.

- A rule with `pkg`, `since` and `until` applies when the version is `since` or higher, and lower than `until`. A missing bound has no limit.
- hk reads the installed version from `node_modules`. When the package is not installed, hk uses the lower bound of its range in `package.json`.
- When hk does not know the version, a rule applies only when it has no `until`.
- A rule without `pkg` always applies.

These stack plugins start when `package.json` names their package:

| Plugin | Starts with |
| --- | --- |
| `tailwind` | `tailwindcss` |
| `ngrx` | `@ngrx/signals` or `@ngrx/store` |
| `sass` | `sass` |
| `echarts` | `echarts` or `ngx-echarts` |

To turn off a plugin, add `"!<id>"` to `plugins` in `harness.json`. For example, `"!tailwind"`.

## Change rules with notes

Each rule has an id, for example `a11y.name`. To see the ids, run `hk rules --ids`. Each line is `<id>  <text>`.

A note file `.agents/notes/<folder>/rules.md` changes rules for the files in that folder. Each line is `- <rule-id>: <new text>` or `- <rule-id>: off`.

- New text replaces the text of the rule. `off` removes the rule.
- The folder nearest to the file wins. The root folder applies to all files.
- To add a line, run `hk notes add "<rule-id>: <text>" --type rules --path <folder>`.

## Upstream skills

Some stack plugins know where the library authors publish their best practices. For each such plugin that the repo uses, `hk sync` writes an Agent Skill. The skill follows the [Agent Skills specification](https://agentskills.io/specification).

- The skill is `hk-<id>/SKILL.md`. hk writes it to `.agents/skills` for all agents, and to `.claude/skills` for Claude Code.
- The agent loads only the short description at first. It reads the steps of the skill when the task is about the library.
- The steps name the MCP tool, the `llms.txt` file, the Context7 library and the documentation pages of the authors.
- The repo rules from `hk context` come first, before the advice of the authors.
- The skill has `generator: hk` in its metadata. When a plugin is not in use, `hk sync` removes its skill. `hk sync` does not change a skill that you wrote.
- A plugin gives its sources in the `upstream` field of `Plugin`.

## Limits for files that an LLM reads

The `llm` limit in `limits` is the maximum number of lines of a markdown file that an LLM reads. The default is 40. These files use it: `SKILL.md`, the files of a skill, notes, subagent files, `AGENTS.md` and `CLAUDE.md`. Other markdown files use `md`.

A subagent file has only the lines of its role. It tells the agent to run `hk context <paths> --role <id>`. This command gives the shared rules, one time.
