# Gotchas for review files in packages/gate/src

- an hk program word with a hidden suffix, such as pnpm exec hk$EMPTY approve harness.json or HK=hk then $HK approve, is not found by isHk, and HK_PART still allows the part, so the agent approves its own change -> treat a command word that holds $, a backtick or a glob as a hidden hk call and ask; better, let the approve command refuse without a grant from the hook (2026-12-18)
- hidesHkSubcommand matches the word hk anywhere, so grep -rn "hk" packages/, rg hk . and a commit message such as feat(hk): x ask the user -> look for hk only in the command word position of a part (after env, pnpm, pnpm exec, npx, xargs, sh -c, eval) (2026-12-18)
