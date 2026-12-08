# @eskwisit/ste

The ASD-STE100 dictionary (Issue 9) and a prose check. ASD-STE100 is Simplified Technical English.

## Install

```sh
pnpm add -D @eskwisit/ste
```

`pdfjs-dist` is optional. Install it only to import the dictionary from the ASD-STE100 PDF.

## What it checks

- Words that are not approved. The check gives the approved words to use.
- Sentences of more than 20 words.
- Contractions.
- It does not check code. It lets you use technical names and the terms of the profile.

## API

| Export | Use |
| --- | --- |
| `checkProse(text, options)` | Gives the problems in a Markdown text, with the line of each problem. |
| `checkSentence(sentence, options)` | Gives the problems in one sentence. |
| `defaultLexicon()` | Gives the dictionary of the package, or your imported dictionary. |
| `extract(pdf)` | Reads the dictionary from the ASD-STE100 PDF. |

`hk ste` in `@eskwisit/gate` uses this package.

## License

MIT. ASD-STE100 is a specification of ASD.
