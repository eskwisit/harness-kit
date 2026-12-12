import { readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import type { Command, CommandContext } from '@eskwisit/core';
import { findSkills } from './discover.ts';
import { readHarness } from './harness-file.ts';
import { migrateSkill } from './migrate-skill.ts';
import { parseSkill } from './parse-skill.ts';
import { findHarness, runSteps } from './run.ts';
import { skillProblems } from './skill-problems.ts';

const USAGE = 'hk skills <ls|migrate|run|check>. migrate: hk skills migrate [names] [--dry-run]. run: hk skills run <name> [--dry-run]';

const nameOf = (root: string, file: string): string => {
  const h = readHarness(root, file);
  if (h && typeof h !== 'string') return h.name;
  return parseSkill(readFileSync(join(root, file), 'utf8')).name || basename(dirname(file));
};

function list(root: string, ctx: CommandContext): number {
  for (const file of findSkills(root)) {
    const h = readHarness(root, file);
    const counts = h && typeof h !== 'string' ? `${h.rules.length} rules, ${h.steps.length} steps, ${h.forbid.length} forbid` : 'markdown only';
    ctx.out(`${file}: ${nameOf(root, file)} (${counts})`);
  }
  return 0;
}

function migrate(root: string, names: string[], dryRun: boolean, ctx: CommandContext): number {
  const files = findSkills(root).filter((f) => !names.length || names.includes(nameOf(root, f)) || names.includes(basename(dirname(f))));
  for (const file of files) {
    const s = migrateSkill(root, file, { dryRun });
    ctx.out(`${dryRun ? 'would migrate' : 'migrated'} ${s.file}: ${s.rules} rules, ${s.steps} steps, ${s.forbid} forbid, ${s.globs} globs${s.changed ? '' : ' (no change)'}`);
  }
  return 0;
}

function check(root: string, ctx: CommandContext): number {
  const found = findSkills(root).flatMap((file) => skillProblems(root, file).map((m) => `${file}: ${m}`));
  found.forEach((l) => ctx.out(l));
  return found.length ? 1 : 0;
}

/**
 * Runs one skills subcommand: ls, migrate, run or check.
 * @param args - The subcommand and its arguments.
 * @param ctx - The CLI context.
 * @returns The exit code.
 */
export function skills(args: string[], ctx: CommandContext): number {
  const [sub, ...rest] = args;
  const root = ctx.root();
  const { values, positionals } = parseArgs({ args: rest, allowPositionals: true, options: { 'dry-run': { type: 'boolean' } } });
  if (sub === 'ls') return list(root, ctx);
  if (sub === 'migrate') return migrate(root, positionals, !!values['dry-run'], ctx);
  if (sub === 'check') return check(root, ctx);
  if (sub === 'run') {
    const harness = positionals[0] ? findHarness(root, positionals[0]) : undefined;
    if (!harness) return ctx.fail(positionals[0] ? `no harness for skill ${positionals[0]}. Run: hk skills ls` : USAGE);
    return runSteps(root, harness, { dryRun: !!values['dry-run'], out: ctx.out });
  }
  return ctx.fail(USAGE);
}

skills.help = USAGE;

/** The hk subcommands of the skills harness. */
export const commands: Record<string, Command> = { skills };
