#!/bin/sh
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
in=$(cat)
i=npm; [ -f bun.lock ] || [ -f bun.lockb ] && i=bun; [ -f yarn.lock ] && i=yarn; [ -f pnpm-lock.yaml ] && i=pnpm
b=node_modules/.bin/hk
if [ -x "$b" ]; then
  d=$(mktemp -d 2>/dev/null || echo "${TMPDIR:-/tmp}/hk-$$"); mkdir -p "$d" 2>/dev/null; er="$d/err"
  printf '%s' "$in" > "$d/in"
  node_modules/.bin/hk hook < "$d/in" > "$d/out" 2> "$er" &
  p=$!
  trap 'kill "$p" 2>/dev/null; rm -rf "$d"; exit 143' TERM INT HUP
  wait "$p"; rc=$?
  trap - TERM INT HUP
  out=$(cat "$d/out" 2>/dev/null)
  [ -s "$er" ] && cat "$er" >&2
  m="hk crashed with exit code $rc: $(head -n1 "$er" | tr -cd '[:print:]' | tr -d '"\\' | cut -c1-160). The hk rules, guard and checks are off. Run: $i install, then restart the session."
  rm -rf "$d"
  [ -n "$out" ] && { printf '%s\n' "$out"; exit "$rc"; }
  [ "$rc" -eq 0 ] && exit 0
else
  m="hk is not installed in this repo: node_modules/.bin/hk is missing. The hk rules, guard and checks are off. Run: $i install, then restart the session."
fi
e=$(printf '%s' "$in" | grep -Eo '"(hook_event_name|hookEventName)"[[:space:]]*:[[:space:]]*"[^"]*"' | head -n1 | sed 's/.*"\([^"]*\)"$/\1/')
case "$e" in SessionStart|UserPromptSubmit) ;; *) exit 0;; esac
k=$(printf '%s' "$in" | grep -Eo '"(session_id|conversation_id|conversationId)"[[:space:]]*:[[:space:]]*"[^"]*"' | head -n1 | sed 's/.*"\([^"]*\)"$/\1/' | tr -c 'A-Za-z0-9\n' _ | tr -d '\n')
k="${TMPDIR:-/tmp}/hk-warn-${k:-$PPID}"
[ -n "$(find "$k" -mmin -720 2>/dev/null)" ] && exit 0
: > "$k" 2>/dev/null
printf '{"systemMessage":"%s","hookSpecificOutput":{"hookEventName":"%s","additionalContext":"%s"}}\n' "$m" "$e" "$m"
exit 0
