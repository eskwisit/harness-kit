import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The end-to-end setup of a repo: the paths of the specs and the command that runs them. */
export type E2e = { write: string[]; command?: string };

const BASE = ['e2e/**', '**/e2e/**', '**/*-e2e/**', '**/*.e2e.ts', '**/*.e2e-spec.ts'];
const TOOLS: Record<string, { config: RegExp; write: string[]; run: string }> = {
  playwright: { config: /^playwright\.config\.[cm]?[jt]s$/, write: ['playwright/**', '**/*.pw.ts'], run: 'playwright test' },
  cypress: { config: /^cypress\.config\.[cm]?[jt]s$/, write: ['cypress/**', '**/cypress/**', '**/*.cy.ts'], run: 'cypress run' },
};

function dirs(root: string): string[] {
  const below = ['apps', 'projects', 'packages', 'e2e'].flatMap((d) =>
    existsSync(join(root, d)) ? readdirSync(join(root, d), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(d, e.name)) : [],
  );
  return ['', ...below];
}

function testDir(root: string, dir: string, file: string): string[] {
  const m = /testDir\s*:\s*['"`]\.?\/?([^'"`]+)['"`]/.exec(readFileSync(join(root, dir, file), 'utf8'));
  return m?.[1] ? [`${dir ? `${dir}/` : ''}${m[1].replace(/\/$/, '')}/**`] : [];
}

/**
 * Finds the end-to-end tools of a repo from their config files: Playwright, Cypress, or none.
 * @param root - The repo root.
 * @param run - The command that runs package binaries, for example `pnpm` or `npx`.
 * @param nx - True for an Nx workspace. Then the command is the e2e target of Nx.
 * @returns The spec paths for the e2e-tester role and the e2e command.
 */
export function detectE2e(root: string, run: string, nx: boolean): E2e {
  const write = new Set(BASE);
  const found: string[] = [];
  for (const dir of existsSync(root) ? dirs(root) : []) {
    for (const file of readdirSync(join(root, dir))) {
      for (const [name, tool] of Object.entries(TOOLS)) {
        if (!tool.config.test(file)) continue;
        found.push(name);
        tool.write.forEach((g) => write.add(g));
        if (name === 'playwright') testDir(root, dir, file).forEach((g) => write.add(g));
      }
    }
  }
  const first = found[0] && TOOLS[found[0]];
  const command = nx ? `${run} nx affected -t e2e --base={base}` : first ? `${run} ${first.run}` : undefined;
  return { write: [...write], ...(command ? { command } : {}) };
}
