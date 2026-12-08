#!/usr/bin/env node
import { existsSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { commandContext, type Command, type CommandContext } from './command-context.ts';
import { context } from './context.ts';
import { detect, load, PROFILE_FILE, serialize } from './profile.ts';
import { ROLES } from './roles.ts';
import { sync } from './sync.ts';

const HARNESSES = ['@eskwisit/gate', '@eskwisit/commit', '@eskwisit/superagent', '@eskwisit/harness-notes'];

const builtins: Record<string, Command> = {
  init: (args, ctx) => {
    const file = join(ctx.root(), PROFILE_FILE);
    if (existsSync(file) && !args.includes('--force')) return ctx.fail(`${PROFILE_FILE} exists. Use --force to write it again.`);
    writeFileSync(file, serialize(detect(ctx.root())));
    ctx.out(`wrote ${PROFILE_FILE}`);
    return 0;
  },
  roles: (_args, ctx) => {
    for (const r of ROLES) ctx.out(`${r.id}: ${r.does}${r.write.length ? '' : ' (read only)'}`);
    return 0;
  },
  context: async (args, ctx) => {
    const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { role: { type: 'string' } } });
    ctx.out(context(load(ctx.root()), positionals, values.role));
    const notes = await harness(ctx.root(), '@eskwisit/harness-notes');
    if (notes) await notes['notes']!(['context', ...positionals], ctx);
    return 0;
  },
  sync: (args, ctx) => {
    const stale = sync(load(ctx.root()), args.includes('--check'));
    if (args.includes('--check') && stale.length) return ctx.fail(`stale: ${stale.join(', ')}. Run: hk sync`);
    ctx.out(stale.length ? `wrote ${stale.join(', ')}` : 'up to date');
    return 0;
  },
};

async function harness(root: string, name: string): Promise<Record<string, Command> | null> {
  try {
    const path = createRequire(join(root, 'package.json')).resolve(`${name}/commands`);
    return ((await import(pathToFileURL(path).href)) as { commands: Record<string, Command> }).commands;
  } catch {
    try {
      return ((await import(`${name}/commands`)) as { commands: Record<string, Command> }).commands;
    } catch {
      return null;
    }
  }
}

async function find(name: string, ctx: CommandContext): Promise<Command | null> {
  if (builtins[name]) return builtins[name];
  for (const h of HARNESSES) {
    const cmds = await harness(ctx.root(), h);
    if (cmds?.[name]) return cmds[name];
  }
  return null;
}

const ctx = commandContext(fileURLToPath(import.meta.url));
const [name = 'help', ...rest] = process.argv.slice(2);
try {
  const handler = name === 'help' ? null : await find(name, ctx);
  if (!handler) {
    ctx.out(`hk <init|roles|context|sync|gate|ste|commit|ticket|plan|run|notes>. Install the harness package of a missing command: ${HARNESSES.join(', ')}.`);
    process.exitCode = name === 'help' ? 0 : 1;
  } else process.exitCode = await handler(rest, ctx);
} catch (e) {
  process.exitCode = ctx.fail(e instanceof Error ? e.message : String(e));
}
