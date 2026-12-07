import { existsSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { load, type Command } from '@eskwisit/harness';
import { commit, plan, validate } from './commit.ts';

const ORDER = 'Order: deps and config, testing, util, common, data-access, data-store, ui, shared, domains, apps, docs. Add ! after the scope for a break of a published API.';

const commitCommand: Command = (args, ctx) => {
  const profile = load(ctx.root());
  if (args[0] === 'check') {
    const msg = args[1] && existsSync(args[1]) ? readFileSync(args[1], 'utf8') : (args[1] ?? '');
    const errors = validate(msg, profile);
    errors.forEach((e) => ctx.out(`commit: ${e}`));
    return errors.length ? 1 : 0;
  }
  if (args[0] === 'plan') {
    for (const g of plan(profile)) ctx.out(`${g.scope}: ${g.files.join(' ')}`);
    ctx.out(ORDER);
    return 0;
  }
  const split = args.indexOf('--');
  const { values } = parseArgs({ args: split < 0 ? args : args.slice(0, split), options: { message: { type: 'string', short: 'm' } } });
  if (!values.message) return ctx.fail('give -m "<type>(<scope>): <summary>" -- <paths>');
  ctx.out(commit(profile, values.message, split < 0 ? [] : args.slice(split + 1)));
  return 0;
};

/** The hk subcommands of the commit harness. */
export const commands: Record<string, Command> = { commit: commitCommand };
