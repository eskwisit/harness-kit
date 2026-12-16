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
