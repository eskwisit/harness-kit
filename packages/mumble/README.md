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
| `ultra` | Caveman: parts of sentences, no filler, arrows for cause and result. |
| `off` | No voice rules. |

To change the voice, send `/mumble <voice>`. The voice is kept in `~/.config/mumble/config.json`.

## What it does

- It adds the voice rules to the system instructions and a short reminder to each message.
- It checks each final reply against the voice.
- It makes each text tool result of more than 1200 characters shorter. The errors, the start and the end stay.
- When all the tests of a test run are correct, only the summary lines of the test log stay.
- It keeps the full output in a temporary folder that only you can read. The short result gives its path.
- It does not make the output of the read, edit, write and task tools shorter.
- It does not send network requests.

## License

MIT
