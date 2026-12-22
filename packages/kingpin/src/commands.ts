import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { hkCommand, load, userSettings, type Command } from '@eskwisit/core';
import { busCommand } from './bus-command.ts';
import { plan } from './plan.ts';
import { run } from './run.ts';
import { startRunJob, waitRunJob } from './run-job.ts';
import { sessionCommands } from './session-commands.ts';
import { ticketCommand } from './ticket-command.ts';
import { brief, cliSpeak } from './brief.ts';
import type { Host } from './host.ts';

function int(name: string, value: string | undefined, fallback: number, min: number): number {
  const n = value === undefined ? fallback : Number(value);
  if (!Number.isInteger(n) || n < min) throw new Error(`--${name} must be an integer >= ${min}`);
  return n;
}

const hostOf = (v?: string): Host => (v === 'pi' || process.env['HK_HOST'] === 'pi' ? 'pi' : 'claude');

const planCommand: Command = async (args, ctx) => {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { host: { type: 'string' }, brief: { type: 'string' } } });
  const request = [positionals.join(' '), values.brief ? readFileSync(values.brief, 'utf8') : ''].filter(Boolean).join('\n\n');
  const made = await plan(load(ctx.root()), request, hostOf(values.host));
  for (const t of made) ctx.out(`${t.id} ${t.role} [${t.paths.join(', ')}]${t.after.length ? ` after ${t.after.join(',')}` : ''}: ${t.goal}`);
  ctx.out('These tickets are drafts. Show them to the user and get an OK in this session. Then start them with: hk ticket ok');
  return 0;
};

const briefCommand: Command = async (args, ctx) => {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { host: { type: 'string' } } });
  const profile = load(ctx.root());
  const made = await brief(profile, positionals.join(' '), cliSpeak(profile, hostOf(values.host)));
  ctx.out(made.text.trim());
  ctx.out(`Brief: ${made.file}. Show it to the user and get answers to its questions in this session. Then make tickets with: hk plan --brief ${made.file}`);
  return 0;
};

const RUN_HELP = 'hk run [--background] [--wait [id]] [--host claude|pi] [--parallel n] [--retries n] [--timeout min]: Run the todo tickets. --background starts the run as a job and returns at once. hk run --wait [id] waits at most 40 s and shows the new log lines; without id it waits for the last run job of the repo. Exit 75 means the run still runs. The exit code at the end is the exit code of the run.';

const runCommand: Command = async (args, ctx) => {
  const { values, positionals } = parseArgs({
    args,
    options: { host: { type: 'string' }, parallel: { type: 'string' }, retries: { type: 'string' }, timeout: { type: 'string' }, background: { type: 'boolean' }, wait: { type: 'boolean' } },
    allowPositionals: true,
  });
  if (values.wait) return waitRunJob(ctx.root(), positionals[0] ?? '', hkCommand(load(ctx.root())), ctx.out);
  if (values.background) return startRunJob(ctx.root(), args.filter((a) => a !== '--background'), hkCommand(load(ctx.root())), ctx.out);
  const profile = load(ctx.root(), userSettings());
  const ok = await run(profile, {
    host: hostOf(values.host),
    parallel: int('parallel', values.parallel, profile.run.parallel, 1),
    retries: int('retries', values.retries, profile.run.retries, 0),
    timeoutMin: int('timeout', values.timeout, profile.run.timeout, 1),
    cli: ctx.cli,
    log: ctx.out,
  });
  return ok ? 0 : 1;
};

/** The hk subcommands of the kingpin harness. */
export const commands: Record<string, Command> = { ticket: ticketCommand, brief: briefCommand, plan: planCommand, run: Object.assign(runCommand, { help: RUN_HELP }), bus: busCommand, session: sessionCommands };
