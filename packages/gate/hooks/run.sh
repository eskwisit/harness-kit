#!/bin/sh
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
[ -x node_modules/.bin/hk ] || exit 0
exec node_modules/.bin/hk hook
