# MCP servers

hk finds the MCP servers that each coding agent has. It only reads these files. It keeps the names of the env keys. It does not keep their values or the headers. When a project server and a user server have the same name, the project server wins.

| Agent | Project file | User file |
| --- | --- | --- |
| Claude Code | `<root>/.mcp.json` | `~/.claude.json`: `mcpServers` and `projects[<root>].mcpServers` |
| Codex | `<root>/.codex/config.toml` | `~/.codex/config.toml`: `[mcp_servers.*]` |
| Cursor | `<root>/.cursor/mcp.json` | `~/.cursor/mcp.json` |
| Antigravity | none | `~/.gemini/antigravity/mcp_config.json` |
| pi (PI-Desktop reads the same files) | `<root>/.pi/mcp.json` | `~/.pi/agent/mcp.json` |

hk matches each server by its name, its command or its URL. This table routes a known server to its roles:

| Server | Roles |
| --- | --- |
| `angular-cli` | `angular-ui`, `migrator` |
| `playwright` | `e2e-tester` |
| `figma` | `designer`, `angular-ui` |
| `nx` | all roles |
| `context7` | all roles |
| `chrome-devtools` | `angular-ui`, `e2e-tester` |
| Unknown server | `reviewer`, `explorer` |

- `hk context <paths> --role <role>` adds one line for each known server of the role. The `reviewer` and `explorer` roles also get the names of the unknown servers.
- The generated subagent files read the project files only. They do not change from user to user.
- `hk mcp` lists each server with its agent, scope, type and roles. `hk mcp --json` prints the same data as JSON.
- `hk run` gives each Claude worker a config file with only the servers of its role. The worker starts with `--mcp-config <file> --strict-mcp-config`. Each env key is `${NAME}`, so the file does not hold a secret. Pi workers get no MCP server.
- To turn off MCP for a repo, set `"mcp": false` in the profile.
