import type { Plugin } from '@eskwisit/core';
import { inbox } from './bus.ts';
import { commands } from './commands.ts';
import { candidates } from './models.ts';

/** The kingpin harness for hk: tickets, workers, the models of the agents and the message bus between sessions. */
export const plugin: Plugin = { commands, inbox, models: (profile, role, host) => candidates(host, role, profile.models) };
