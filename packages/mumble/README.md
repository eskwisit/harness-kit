# @eskwisit/mumble

A plugin for agents. It sets a short voice for the replies, checks each reply and makes long tool output shorter. Most tokens of an agent are input: the tool output and the context. Thus the shorter tool output gives the largest decrease.

## Install

- Claude Code: `claude plugin marketplace add eskwisit/harness-kit`, then `claude plugin install mumble@harness-kit`.
- pi: `pi install npm:@eskwisit/mumble`.
- PI-Desktop: download `eskwisit.mumble-<version>.piplug` from the latest GitHub release. Open the plugins page of PI-Desktop and install the file. Then give the `agent.extension` permission.

## Voices

| Voice | Replies |
| --- | --- |
| `ste` | The prose is in ASD-STE100. Code, commands and names stay the same. This is the default. |
| `mumble` | Short replies. |
| `ultra` | Parts of sentences, no filler, arrows for cause and result. |
| `off` | No voice rules. |

To change the voice, send `/mumble <voice>`. The voice is kept in `~/.config/mumble/config.json`. The `agents.voice` value in the `harness.json` of the repo comes before that file: `terse` gives `mumble`, `normal` gives `off`. A switch in the session comes before the two.

## What it does

- It adds the voice rules to the system instructions and a short reminder to each message.
- It checks each final reply against the voice.
- It makes each text tool result of more than 1200 characters shorter. The errors, the start and the end stay.
- A shell result can be JSON with `stdout` and `stderr`. Mumble makes the two texts shorter by line. The result is correct JSON, and the other fields do not change.
- When all the tests of a test run are correct, only the summary lines of the test log stay.
- It keeps the full output in `.hk/mumble/<session>/` of the working folder. The short result gives its path. The agent can read this file without an approval prompt. The folder has a `.gitignore` with `*`, so git ignores the files. Each write removes the files that are older than 7 days. When mumble cannot write to the working folder, it uses a temporary folder that only you can read.
- It does not make the output of the read, edit, write and task tools shorter.
- It does not send network requests.

## Results

The voice benchmark of 2026-12-09 has 48 runs on 4 tasks. All runs did their task correctly.

- On the explain tasks, `ultra` gives 35% fewer reply words than no voice. On all tasks, it gives 19% fewer output tokens. It costs 25% less than caveman.
- `ste` also gives 36% fewer reply words, but not fewer output tokens.
- With `ste`, the model thinks before its reply in 8 of 12 runs. With no voice, it does this in 3 of 12 runs. These hidden tokens cancel the decrease.

## License

MIT
