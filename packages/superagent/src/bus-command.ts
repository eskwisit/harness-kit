import type { Command } from '@eskwisit/core';
import { me, post, sessions, take } from './bus.ts';

/**
 * Runs `hk bus`: send messages to other sessions of the repo and read the messages for this session.
 * @param args - `post <to> <text>`, `read`, `who` or `me`.
 * @param ctx - The command context.
 * @returns The exit code.
 */
export const busCommand: Command = (args, ctx) => {
  const root = ctx.root();
  const [sub, to, ...words] = args;
  if (sub === 'post' && to && words.length) {
    const m = post(root, me(root), to, words.join(' '));
    ctx.out(`sent to ${m.to}`);
    return 0;
  }
  if (sub === 'read') {
    for (const m of take(root, me(root))) ctx.out(`${m.at} ${m.from} -> ${m.to}: ${m.text}`);
    return 0;
  }
  if (sub === 'who') {
    ctx.out(sessions(root).join('\n'));
    return 0;
  }
  if (sub === 'me') {
    ctx.out(me(root));
    return 0;
  }
  return ctx.fail('hk bus post <name|all> <text> | read | who | me. The session name is HK_SESSION, else the branch.');
};
