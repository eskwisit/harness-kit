#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { commandContext } from '@eskwisit/harness';
import { notesCommand } from './commands.ts';

const ctx = commandContext(fileURLToPath(import.meta.url));
try {
  process.exitCode = notesCommand(process.argv.slice(2), ctx);
} catch (e) {
  process.exitCode = ctx.fail(e instanceof Error ? e.message : String(e));
}
