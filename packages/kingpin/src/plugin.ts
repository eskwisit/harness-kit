import type { Plugin } from '@eskwisit/core';
import { inbox } from './bus.ts';
import { commands } from './commands.ts';
import { discoverPins } from './discover-pins.ts';
import { candidates } from './models.ts';
import { session } from './session.ts';
import { sweepTemp } from './sweep-temp.ts';

/** The kingpin harness for hk: tickets, workers, the worktrees of agent sessions, the models of the agents, the models that the agent can use, the message bus between sessions and the removal of old temporary files at the start of a session. */
export const plugin: Plugin = {
  commands,
  inbox,
  session,
  start: (root) => {
    sweepTemp(root);
    return [];
  },
  models: (profile, role, host) => candidates(host, role, profile.models),
  discover: () => discoverPins(),
};
