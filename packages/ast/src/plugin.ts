import type { Plugin } from '@eskwisit/core';
import { bypass } from './bypass.ts';

/** The AST harness for hk. Its `bypass` check takes the place of the line check of the gate. */
export const plugin: Plugin = { checks: { bypass } };
