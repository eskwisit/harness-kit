import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { agentEvents, agentsOf, logAgent } from './agent-log.ts';
import { agentLine, agentsTable } from './agent-view.ts';
import type { Command, CommandContext } from './command-context.ts';

const USAGE = 'hk agents [--all] [--watch] | hk agents start --role <role> --goal "<goal>" [--model <model>] [--id <id>] | hk agents end <id> [--status done|failed|blocked] [--note "<text>"]';
const RECENT = 15;

const session = () => process.env['HK_SESSION'] || 'cli';
const by = () => process.env['HK_AGENT_BY'] || 'cli';

function table(root: string, all: boolean): string[] {
  const agents = agentsOf(agentEvents(root));
  const running = agents.filter((a) => a.status === 'running');
  const rest = agents.filter((a) => a.status !== 'running').slice(all ? 0 : -RECENT);
  return agentsTable([...running, ...rest], Date.now());
}

function start(args: string[], ctx: CommandContext): number {
  const { values } = parseArgs({ args, options: { role: { type: 'string' }, goal: { type: 'string' }, model: { type: 'string' }, id: { type: 'string' }, where: { type: 'string' } } });
  if (!values.role || !values.goal) return ctx.fail(USAGE);
  const root = ctx.root();
  const id = values.id ?? `A${agentEvents(root).filter((e) => e.kind === 'start' && /^A\d+$/.test(e.id)).length + 1}`;
  const ev = logAgent(root, { kind: 'start', id, session: session(), by: by(), status: 'running', role: values.role, goal: values.goal, model: values.model, where: values.where, attempt: 1 });
  ctx.out(agentLine(ev));
  return 0;
}

function end(args: string[], ctx: CommandContext): number {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { status: { type: 'string' }, note: { type: 'string' } } });
  const id = positionals[0];
  if (!id) return ctx.fail(USAGE);
  const root = ctx.root();
  if (!agentsOf(agentEvents(root)).some((a) => a.id === id)) return ctx.fail(`no agent ${id}. See: hk agents`);
  ctx.out(agentLine(logAgent(root, { kind: 'end', id, session: session(), by: by(), status: values.status ?? 'done', note: values.note })));
  return 0;
}

async function watch(ctx: CommandContext, all: boolean): Promise<number> {
  for (;;) {
    process.stdout.write('\x1b[2J\x1b[H');
    table(ctx.root(), all).forEach((l) => ctx.out(l));
    await sleep(1000);
  }
}

/**
 * The `hk agents` command: it shows the agents of the repo, and lets any agent add its subagents to the log.
 * @param args - The arguments after `agents`.
 * @param ctx - The command context.
 * @returns The exit code.
 */
export const agentsCommand: Command = async (args, ctx) => {
  const [sub, ...rest] = args;
  if (sub === 'start') return start(rest, ctx);
  if (sub === 'end') return end(rest, ctx);
  const { values } = parseArgs({ args, options: { all: { type: 'boolean' }, watch: { type: 'boolean' } } });
  if (values.watch) return watch(ctx, !!values.all);
  table(ctx.root(), !!values.all).forEach((l) => ctx.out(l));
  return 0;
};
