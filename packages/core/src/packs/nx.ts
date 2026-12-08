import type { Rule } from '../rules.ts';

export const nx: Rule[] = [
  { id: 'nx.boundaries', text: 'Do not loosen module boundary rules. Move the code to the correct layer or pass data from above.' },
  { id: 'nx.run', text: 'Run tasks through nx: nx affected -t lint test build.' },
  { id: 'nx.generators', text: 'Create projects and entry points with nx generators. Do not copy them by hand.', roles: ['angular-ui', 'migrator'] },
];
