type Warning = { events: string; format: string; values: string };

const CLAUDE_STYLE: Warning = {
  events: 'SessionStart|UserPromptSubmit',
  format: '{"systemMessage":"%s","hookSpecificOutput":{"hookEventName":"%s","additionalContext":"%s"}}',
  values: '"$m" "$e" "$m"',
};

const WARNINGS: Record<string, Warning> = {
  claude: CLAUDE_STYLE,
  codex: CLAUDE_STYLE,
  cursor: { events: 'sessionStart', format: '{"additional_context":"%s"}', values: '"$m"' },
  antigravity: { events: 'SessionStart|PreInvocation', format: '{"injectSteps":[{"systemMessage":{"systemMessage":"%s"}}]}', values: '"$m"' },
};

const INSTALL = 'i=npm; [ -f bun.lock ] || [ -f bun.lockb ] && i=bun; [ -f yarn.lock ] && i=yarn; [ -f pnpm-lock.yaml ] && i=pnpm';
const FIELD = (names: string) => `grep -Eo '"(${names})"[[:space:]]*:[[:space:]]*"[^"]*"' | head -n1 | sed 's/.*"\\([^"]*\\)"$/\\1/'`;
const OFF = 'The hk rules, guard and checks are off. Run: $i install, then restart the session.';

function warnTail(warning: Warning | undefined): string[] {
  if (!warning) return ['exit 0'];
  return [
    `e=$(printf '%s' "$in" | ${FIELD('hook_event_name|hookEventName')})`,
    `case "$e" in ${warning.events}) ;; *) exit 0;; esac`,
    `k=$(printf '%s' "$in" | ${FIELD('session_id|conversation_id|conversationId')} | tr -c 'A-Za-z0-9\\n' _ | tr -d '\\n')`,
    'k="${TMPDIR:-/tmp}/hk-warn-${k:-$PPID}"',
    '[ -n "$(find "$k" -mmin -720 2>/dev/null)" ] && exit 0',
    ': > "$k" 2>/dev/null',
    `printf '${warning.format}\\n' ${warning.values}`,
    'exit 0',
  ];
}

/**
 * Gives the lines of the shell wrapper of one hk hook. The wrapper never blocks the agent: it runs `hk hook` as a child that it stops when the host stops the wrapper, passes its output on,
 * and when hk is missing or crashes without output it exits 0 with one warning for the agent in the output format of the agent, once for each session.
 * @param agent - The hook adapter id of the coding agent: claude, codex, cursor or antigravity.
 * @param enter - The shell line that goes to the project folder.
 * @param args - The arguments of `hk hook`, with a space in front, or an empty string.
 * @returns The lines of the script.
 */
export function hookScript(agent: string, enter: string, args: string): string[] {
  return [
    enter,
    'in=$(cat)',
    INSTALL,
    'b=node_modules/.bin/hk',
    'if [ -x "$b" ]; then',
    '  d=$(mktemp -d 2>/dev/null || echo "${TMPDIR:-/tmp}/hk-$$"); mkdir -p "$d" 2>/dev/null; er="$d/err"',
    '  printf \'%s\' "$in" > "$d/in"',
    `  node_modules/.bin/hk hook${args} < "$d/in" > "$d/out" 2> "$er" &`,
    '  p=$!',
    '  trap \'kill "$p" 2>/dev/null; rm -rf "$d"; exit 143\' TERM INT HUP',
    '  wait "$p"; rc=$?',
    '  trap - TERM INT HUP',
    '  out=$(cat "$d/out" 2>/dev/null)',
    '  [ -s "$er" ] && cat "$er" >&2',
    `  m="hk crashed with exit code $rc: $(head -n1 "$er" | tr -cd '[:print:]' | tr -d '"\\\\' | cut -c1-160). ${OFF}"`,
    '  rm -rf "$d"',
    '  [ -n "$out" ] && { printf \'%s\\n\' "$out"; exit "$rc"; }',
    '  [ "$rc" -eq 0 ] && exit 0',
    'else',
    `  m="hk is not installed in this repo: node_modules/.bin/hk is missing. ${OFF}"`,
    'fi',
    ...warnTail(WARNINGS[agent]),
  ];
}

/**
 * Gives the shell command of the hk hook for one coding agent. The command never blocks the agent.
 * Without hk in the repo, or when hk crashes without output, the command warns the agent once for each session.
 * @param agent - The coding agent.
 * @returns The command.
 */
export const hookShell = (agent: string): string =>
  hookScript(agent, 'cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)" || exit 0', ` --agent ${agent}`).join('\n');
