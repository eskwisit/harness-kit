import type { Plugin } from '@eskwisit/core';
import { inbox } from './bus.ts';
import { commands } from './commands.ts';

/** The kingpin harness for hk: tickets, workers and the message bus between sessions. */
export const plugin: Plugin = { commands, inbox };
