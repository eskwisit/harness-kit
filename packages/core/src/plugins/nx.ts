import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from '../plugin.ts';
import type { Rule } from '../rules.ts';

const rules: Rule[] = [
  { id: 'nx.boundaries', text: 'Do not loosen module boundary rules. Move the code to the correct layer or pass data from above.' },
  { id: 'nx.run', text: 'Run tasks through nx: nx affected -t lint test build.' },
  { id: 'nx.generators', text: 'Create projects and entry points with nx generators. Do not copy them by hand.', roles: ['angular-ui', 'migrator'] },
];

/** The Nx plugin. It plugs in when the repo has nx.json. */
export const nx: Plugin = { id: 'nx', detect: (root) => existsSync(join(root, 'nx.json')), rules };
