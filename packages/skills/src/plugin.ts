import type { Plugin } from '@eskwisit/core';
import { skillsCheck } from './skills-check.ts';
import { commands } from './commands.ts';
import { skillContext } from './context.ts';

/** The skills harness for hk: the skills command, the skills check and the rules of the skills in the context. */
export const plugin: Plugin = {
  commands,
  checks: { skills: skillsCheck },
  context: skillContext,
};
