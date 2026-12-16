import type { Plugin } from '@eskwisit/core';
import { inbox } from './bus.ts';
import { commands } from './commands.ts';
import { candidates } from './models.ts';
import { session } from './session.ts';

/** The kingpin harness for hk: tickets, workers, the worktrees of agent sessions, the models of the agents and the message bus between sessions. */
export const plugin: Plugin = { commands, inbox, session, models: (profile, role, host) => candidates(host, role, profile.models) };
