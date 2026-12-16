import { load, mainRoot, sessionOf, userSettings, type Command } from '@eskwisit/core';
import { endSession, landSession, startSession } from './session.ts';

const SUBS = ['start', 'land', 'end'];

const sessionCommand: Command = (args, ctx) => {
  const [sub, given] = args;
  if (!sub || !SUBS.includes(sub)) return ctx.fail('use: hk session start <id> | land [id] | end [id]');
  const top = ctx.root();
  const id = given ?? sessionOf(top)?.name ?? process.env['HK_SESSION'];
  if (!id) return ctx.fail(`give the session id: hk session ${sub} <id>`);
  const profile = load(mainRoot(top), userSettings());
  if (sub === 'start') startSession(profile, id).forEach(ctx.out);
  else if (sub === 'land') landSession(profile, id).forEach(ctx.out);
  else endSession(profile, id);
  return 0;
};

/** The hk session subcommand: make, land and remove the worktree of an agent session by hand. The hooks of the agents do it. */
export const sessionCommands: Command = Object.assign(sessionCommand, {
  help: 'hk session start <id> | land [id] | end [id]: Make the worktree of an agent session in .hk-sessions, land its change into the main checkout, or land and remove it. In a session worktree, the id is optional.',
});
