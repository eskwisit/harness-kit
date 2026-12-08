import { parseArgs } from 'node:util';
import type { Command, CommandContext } from '@eskwisit/harness';
import { add, format, init, list, migrate, retire, select, type Kind } from './notes.ts';

const csv = (v?: string) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);

/**
 * Runs one notes subcommand: init, add, context, ls, retire or migrate.
 * @param args - The subcommand and its arguments.
 * @param ctx - The CLI context.
 * @returns The exit code.
 */
export function notesCommand(args: string[], ctx: CommandContext): number {
  const [sub, ...rest] = args;
  const root = ctx.root();
  const { values, positionals } = parseArgs({ args: rest, allowPositionals: true, options: { paths: { type: 'string' }, body: { type: 'string' }, by: { type: 'string' } } });
  if (sub === 'init') {
    init(root);
    ctx.out('made .agents/notes/gotchas and .agents/notes/decisions');
    return 0;
  }
  if (sub === 'add') {
    const [kind, title] = positionals;
    if ((kind !== 'gotcha' && kind !== 'decision') || !title || !values.body) return ctx.fail('harness-notes add <gotcha|decision> "<title>" --paths "<globs>" --body "<text>"');
    ctx.out(add(root, { kind: kind as Kind, title, paths: csv(values.paths), body: values.body }).slug);
    return 0;
  }
  if (sub === 'context') {
    format(select(list(root), positionals)).forEach((l) => ctx.out(l));
    return 0;
  }
  if (sub === 'ls') {
    list(root).forEach((n) => ctx.out(`${n.status} ${n.kind} ${n.slug} [${n.paths.join(', ')}]`));
    return 0;
  }
  if (sub === 'retire') {
    const n = retire(root, positionals[0] ?? '', values.by);
    ctx.out(`retired ${n.slug}${n.by ? ` by ${n.by}` : ''}`);
    return 0;
  }
  if (sub === 'migrate') {
    migrate(root).forEach((n) => ctx.out(`decision ${n.slug}`));
    ctx.out('Check the notes, then delete MEMORY.md.');
    return 0;
  }
  return ctx.fail('harness-notes <init|add|context|ls|retire|migrate>');
}

/** The hk subcommands of the notes harness. */
export const commands: Record<string, Command> = { notes: notesCommand };
