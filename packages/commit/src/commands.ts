import { existsSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { landSession, load, type Command } from '@eskwisit/core';
import { commit, plan, validate } from './commit.ts';
import { describe } from './describe.ts';
import { orderHint } from './order.ts';
import { commitGroups } from './commit-groups.ts';

const commitCommand: Command = async (args, ctx) => {
  const profile = load(ctx.root());
  if (args[0] === 'check') {
    const msg = args[1] && existsSync(args[1]) ? readFileSync(args[1], 'utf8') : (args[1] ?? '');
    const errors = validate(msg, profile);
    errors.forEach((e) => ctx.out(`commit: ${e}`));
    return errors.length ? 1 : 0;
  }
  if (args[0] === 'plan') {
    const groups = plan(profile);
    for (const g of groups) ctx.out(`${g.scope}: ${g.files.join(' ')}`);
    ctx.out(orderHint(groups));
    return 0;
  }
  const split = args.indexOf('--');
  const describing = args[0] === 'describe';
  const rev = describing && args[1] && !args[1].startsWith('-') ? args[1] : '';
  const flags = (split < 0 ? args : args.slice(0, split)).slice(describing ? (rev ? 2 : 1) : 0);
  const { values } = parseArgs({ args: flags, options: { message: { type: 'string', short: 'm' }, single: { type: 'boolean' } } });
  if (!values.message) return ctx.fail('give -m "<type>(<scope>): <summary>" -- <paths>');
  if (describing) {
    ctx.out(describe(profile, rev, values.message));
    return 0;
  }
  const paths = split < 0 ? [] : args.slice(split + 1);
  (values.single ? [commit(profile, values.message, paths)] : commitGroups(profile, values.message, paths)).forEach(ctx.out);
  await landSession(ctx.root(), ctx.out);
  return 0;
};

/** The hk subcommands of the commit harness. */
export const commands: Record<string, Command> = { commit: commitCommand };
