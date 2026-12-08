# @eskwisit/mumble

A plugin for agents. It sets a short voice for the replies, checks each reply and makes long tool output shorter.

## Install

- Claude Code: `claude plugin marketplace add eskwisit/harness-kit`, then `claude plugin install mumble@harness-kit`.
- pi: `pi install npm:@eskwisit/mumble`.
- PI-Desktop: get `mumble-pi-desktop-<version>.zip` from the GitHub release, then install the `pi-desktop` folder.

## Voices

| Voice | Replies |
| --- | --- |
| `ste` | ASD-STE100. This is the default. |
| `mumble` | Short replies. |
| `ultra` | Very short replies. |
| `off` | No voice rules. |

To change the voice, send `/mumble <voice>`. The voice is kept in `~/.config/cbx-mumble/config.json`.

## What it does

- It adds the voice rules to the system instructions and a short reminder to each message.
- It checks each final reply against the voice.
- It makes each text tool result of more than 3000 characters shorter. The errors, the start and the end stay.
- It keeps the full output in a temporary folder that only you can read. The short result gives its path.
- It does not make the output of the read, edit, write and task tools shorter.
- It does not send network requests.

## License

MIT
