import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { agentsCommand } from './agents-command.ts';
import { commandContext, type Command, type CommandContext } from './command-context.ts';
import { saveBaseline } from './baseline.ts';
import { context } from './context.ts';
import { commandUsage, overview, wantsHelp } from './help.ts';
import { hkRules } from './hk-rules.ts';
import { ruleIdLines } from './rule-id-lines.ts';
import { listedPlugins } from './listed-plugins.ts';
import { KNOWN_COMMANDS, unavailableCommandMessage } from './known-commands.ts';
import { missingPackage, missingPackageMessage } from './missing-package.ts';
import { loadPlugins, type Plugin } from './plugin.ts';
import { load, PROFILE_FILE } from './profile.ts';
import { scaffold } from './scaffold.ts';
import { userSettings } from './user-settings.ts';
import { roles } from './roles.ts';
import { landSession, lockLanding } from './land-session.ts';
import { sync } from './sync.ts';
import { syncPi } from './sync-pi.ts';
import { mcpCommand } from './mcp/mcp-command.ts';

const builtins: Record<string, Command> = {
  init: (args, ctx) => {
    const file = join(ctx.root(), PROFILE_FILE);
    if (existsSync(file) && !args.includes('--force')) return ctx.fail(`${PROFILE_FILE} exists. Use --force to write it again.`);
    writeFileSync(file, scaffold(ctx.root()));
    ctx.out(`wrote ${PROFILE_FILE}`);
    return 0;
  },
  roles: (_args, ctx) => {
    for (const r of roles(load(ctx.root()))) ctx.out(`${r.id}: ${r.does}${r.write.length ? '' : ' (read only)'}`);
    return 0;
  },
  rules: (args, ctx) => {
    const profile = load(ctx.root(), userSettings());
    for (const line of args.includes('--ids') ? ruleIdLines(profile) : hkRules(profile)) ctx.out(line);
    return 0;
  },
  context: async (args, ctx) => {
    const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { role: { type: 'string' } } });
    const profile = load(ctx.root(), userSettings());
    const known = roles(profile).map((r) => r.id);
    const roleId = values.role && known.includes(values.role) ? values.role : undefined;
    if (values.role && !roleId) ctx.out(`role ${values.role} is not known, the rules below are for all roles. Roles: ${known.join(', ')}`);
    if (roleId) saveBaseline(profile.root, profile.base, roleId);
    ctx.out(context(profile, positionals, roleId));
    for (const p of await plugins(ctx)) p.context?.(profile.root, positionals).forEach((l) => ctx.out(l));
    return 0;
  },
  sync: (args, ctx) => {
    const profile = load(ctx.root());
    const check = args.includes('--check');
    const stale = sync(profile, check);
    if (check && stale.length) return ctx.fail(`stale: ${stale.join(', ')}. Run: hk sync`);
    if (!check) stale.push(...syncPi(profile));
    ctx.out(stale.length ? `wrote ${stale.join(', ')}` : 'up to date');
    return 0;
  },
  agents: agentsCommand,
  mcp: mcpCommand,
};

const plugins = (ctx: CommandContext): Promise<Plugin[]> => {
  const root = ctx.root();
  return loadPlugins(root, load(root).plugins, undefined, listedPlugins(root));
};

async function find(name: string, ctx: CommandContext): Promise<Command | null> {
  if (builtins[name]) return builtins[name];
  for (const p of await plugins(ctx)) if (p.commands?.[name]) return p.commands[name];
  return null;
}

const failure = (e: unknown, ctx: CommandContext): number => {
  const pkg = missingPackage(e);
  return ctx.fail(pkg ? missingPackageMessage(pkg, process.cwd()) : e instanceof Error ? e.message : String(e));
};

/**
 * Runs the hk CLI for the arguments of the process.
 * @param cli - The absolute path of the hk CLI file.
 * @returns A promise that settles when the command ends. The exit code is in process.exitCode.
 */
export async function main(cli: string): Promise<void> {
  const ctx = commandContext(cli);
  const [name = 'help', ...rest] = process.argv.slice(2);
  const askedHelp = name === 'help' || name === '--help' || name === '-h';
  try {
    const handler = askedHelp ? null : await find(name, ctx);
    if (handler && wantsHelp(rest)) ctx.out(commandUsage(name, handler));
    else if (handler) {
      const landed = name === 'commit' ? await landSession(process.cwd(), ctx.out) : null;
      if (landed) process.chdir(landed);
      const release = name === 'commit' ? await lockLanding(process.cwd()) : () => undefined;
      try {
        process.exitCode = await handler(rest, ctx);
      } finally {
        release();
      }
    } else if (!askedHelp && KNOWN_COMMANDS[name]) {
      process.exitCode = ctx.fail(unavailableCommandMessage(name, KNOWN_COMMANDS[name], process.cwd()));
    } else {
      const names = [...Object.keys(builtins), ...(await plugins(ctx)).flatMap((p) => Object.keys(p.commands ?? {}))];
      ctx.out(overview(names));
      process.exitCode = askedHelp ? 0 : 1;
    }
  } catch (e) {
    process.exitCode = failure(e, ctx);
  }
}
