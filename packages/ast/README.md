# @eskwisit/ast

The AST harness. It checks the code on its syntax tree, not on the text of the lines.

## Install

```sh
pnpm add -D @eskwisit/core @eskwisit/gate @eskwisit/ast typescript@6
```

The package has `"hk": { "plugin": true }`. Thus `hk` uses it when it is a dependency of the repo. No other step is necessary.

## Checks

| Check | Finds |
| --- | --- |
| `bypass` | The same markers as the `bypass` check of the gate. In a JavaScript or TypeScript file, each marker counts only in its part of the syntax tree. |

The `bypass` check of this harness replaces the `bypass` check of the gate. In a code file:

| Marker | Counts in |
| --- | --- |
| A lint disable, a type check bypass, a format bypass or a coverage bypass | A comment. |
| `.only`, `.skip`, `fit` or `xit` | A call. |
| A git hook bypass | A string, a template or JSX text. |
| `any` | A type. |

Thus a rule text in a string or a pattern in a regular expression is not a finding. In other files, for example Markdown or YAML, the check examines each added line, as the gate does.

The markers are in `BYPASS_MARKERS` of `@eskwisit/core`. The two checks use this list.

## API

| Export | Use |
| --- | --- |
| `parse(path, text)` | Gives the syntax tree of a file. It keeps the trees in a cache, by path and text. |
| `sitesOf(source)` | Gives the comments, the strings, the calls and the `any` types of a syntax tree. |
| `bypass` | The check. |

## License

MIT
