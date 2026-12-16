import { parseArgs } from 'node:util';
import type { Command, CommandContext } from '@eskwisit/core';
import { migrateMemory, migrateOld } from './migrate.ts';
import { fileOf } from './gotcha.ts';
import { add, format, remove, select } from './notes.ts';
import { candidates, promoteLines } from './promote.ts';
import { list } from './store.ts';

const USAGE = 'hk notes <add|context|ls|rm|promote|migrate>. add: hk notes add "<cause> -> <fix>" --path <file or folder> [--type <type>] [--sig <gate error signature>]. context: hk notes context <paths> [--limit <n>]';

/**
 * Runs one notes subcommand: add, context, ls, rm or migrate.
 * @param args - The subcommand and its arguments.
 * @param ctx - The CLI context.
 * @returns The exit code.
 */
export function notesCommand(args: string[], ctx: CommandContext): number {
  const [sub, ...rest] = args;
  const root = ctx.root();
  const { values, positionals } = parseArgs({ args: rest, allowPositionals: true, options: { path: { type: 'string' }, type: { type: 'string' }, limit: { type: 'string' }, sig: { type: 'string' } } });
  if (sub === 'add') {
    if (!positionals[0] || !values.path) return ctx.fail(USAGE);
    const r = add(root, { text: positionals[0], path: values.path, ...(values.type ? { type: values.type } : {}), ...(values.sig ? { sig: values.sig } : {}) });
    ctx.out(`${r.refreshed ? `seen ${r.gotcha.seen} times, moved to the end of` : 'added to'} ${fileOf(r.gotcha.scope, r.gotcha.type)}${r.dropped ? `. Removed the oldest: ${r.dropped.text}` : ''}`);
    return 0;
  }
  if (sub === 'context') {
    format(select(root, positionals, values.limit ? Number(values.limit) : undefined)).forEach((l) => ctx.out(l));
    return 0;
  }
  if (sub === 'ls') {
    list(root).forEach((g) => ctx.out(`${fileOf(g.scope, g.type)}: ${g.text} (${g.date}${g.seen > 1 ? `, seen ${g.seen}` : ''})`));
    return 0;
  }
  if (sub === 'promote') {
    const lines = promoteLines(root, candidates(root).length);
    lines.forEach((l) => ctx.out(l));
    if (!lines.length) ctx.out('no gotcha to promote');
    return 0;
  }
  if (sub === 'rm') {
    const [file, words] = positionals;
    if (!file || !words) return ctx.fail('hk notes rm <file> "<words of the gotcha>"');
    ctx.out(`removed ${remove(root, file, words)}`);
    return 0;
  }
  if (sub === 'migrate') {
    const made = [...migrateOld(root), ...migrateMemory(root)];
    made.forEach((g) => ctx.out(`${fileOf(g.scope, g.type)}: ${g.text}`));
    ctx.out(`moved ${made.length} notes into the gotcha tree. Check them. Delete MEMORY.md if it exists.`);
    return 0;
  }
  return ctx.fail(USAGE);
}

/** The hk subcommands of the notes harness. */
export const commands: Record<string, Command> = { notes: notesCommand };
