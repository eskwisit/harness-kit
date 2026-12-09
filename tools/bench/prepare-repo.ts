import { execFileSync } from 'node:child_process';
import { appendFileSync, chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { context, detect, type Profile } from '@eskwisit/core';
import type { Gotcha } from './load-task.ts';

/**
 * A benchmark arm: letters that add one thing each to the plain repo.
 * A: the repo only. R: the rules of hk and the gotchas as text in AGENTS.md, without hk. B: hk, the gotchas in the notes tree and the hooks of hk. M: the mumble plugin.
 * S: hk, and the task goes to one superagent ticket that `hk run` does.
 */
export type Arm = string;

/** The tag of the first commit. The scores compare the work of the agent with it. */
export const BASE = 'bench-base';

/** The hk profile of the fixture. Arm B writes it to harness.json. The scores of the two arms use it. */
export const BENCH_PROFILE = {
  name: 'ts-lib',
  pm: 'pnpm',
  packs: [],
  base: BASE,
  commands: { lint: 'node node_modules/typescript/bin/tsc --noEmit -p .', test: 'node --test "test/**/*.test.ts"' },
  commit: { scopes: [], sign: false },
  checks: ['protected', 'bypass', 'comments', 'docs', 'limits', 'naming', 'ste'],
} as const;

const HARNESSES = ['core', 'gate', 'commit', 'notes', 'ste', 'superagent'];

/**
 * Makes a new git repo from the fixture in the temporary folder of the system.
 * @param root - The root of harness-kit.
 * @param arm - The benchmark arm.
 * @param task - The folder of the task and its gotchas. The files of `<folder>/seed` go on top of the fixture.
 * @returns The repo folder. Its first commit has the tag {@link BASE}.
 */
export function prepareRepo(root: string, arm: Arm, task: { dir: string; gotchas?: Gotcha[] }): string {
  const dir = mkdtempSync(join(tmpdir(), `hk-bench-${arm}-`));
  cpSync(join(root, 'tools/bench/fixture'), dir, { recursive: true });
  if (existsSync(join(task.dir, 'seed'))) cpSync(join(task.dir, 'seed'), dir, { recursive: true });
  mkdirSync(join(dir, 'node_modules/@eskwisit'), { recursive: true });
  symlinkSync(realpathSync(join(root, 'node_modules/typescript')), join(dir, 'node_modules/typescript'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
  git('init', '-q');
  git('config', 'user.name', 'bench');
  git('config', 'user.email', 'bench@localhost');
  git('config', 'commit.gpgsign', 'false');
  if (arm.includes('B') || arm.includes('S')) addHk(root, dir, task.gotchas ?? []);
  if (arm.includes('R')) addRules(dir, task.gotchas ?? []);
  git('add', '-A');
  git('commit', '-qm', 'chore: add the library');
  git('tag', BASE);
  return dir;
}

function addHk(root: string, dir: string, gotchas: Gotcha[]): void {
  const cli = join(root, 'packages/core/src/cli.ts');
  for (const name of HARNESSES) symlinkSync(realpathSync(join(root, 'node_modules/@eskwisit', name)), join(dir, 'node_modules/@eskwisit', name));
  writeFileSync(join(dir, 'harness.json'), `${JSON.stringify(BENCH_PROFILE, null, 2)}\n`);
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
  pkg.scripts['hk'] = `node --conditions=hk-source ${cli}`;
  writeFileSync(join(dir, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
  mkdirSync(join(dir, 'node_modules/.bin'), { recursive: true });
  writeFileSync(join(dir, 'node_modules/.bin/hk'), `#!/bin/sh\nexec "${process.execPath}" --conditions=hk-source "${cli}" "$@"\n`);
  chmodSync(join(dir, 'node_modules/.bin/hk'), 0o755);
  const hk = (...args: string[]) => execFileSync(process.execPath, ['--conditions=hk-source', cli, ...args], { cwd: dir, stdio: 'ignore' });
  hk('sync');
  for (const g of gotchas) hk('notes', 'add', g.text, '--path', g.path);
}

const COMMIT_RULES = [
  '- Write each commit message as `<type>(<scope>): <summary>`. The types are build, chore, ci, docs, feat, fix, perf, refactor, revert, style and test. The header has 72 characters or fewer.',
  '- Start the summary with a lowercase letter. Use the imperative. Do not put a period at the end.',
  '- Do not write the name of an AI tool in a commit message, and do not add a co-author or a generated-by line.',
  '- Write the commit summary, the JSDoc and the Markdown in ASD-STE100 Simplified Technical English.',
  '- Do not change harness.json, AGENTS.md, CLAUDE.md, tsconfig.json or the lint configuration.',
];

/**
 * Writes the rules that hk gives for the fixture and the gotchas of the task as text, without the hk tools.
 * @param dir - The repo folder.
 * @param gotchas - The gotchas of the task.
 * @returns Nothing.
 */
export function addRules(dir: string, gotchas: Gotcha[] = []): void {
  const profile = { ...detect(dir), ...BENCH_PROFILE, root: dir, packs: [] } as unknown as Profile;
  const rules = context(profile, ['src/index.ts', 'test/index.test.ts']).split('\n').filter((l) => l.startsWith('- '));
  writeFileSync(join(dir, 'AGENTS.md'), ['# Agents', '', 'Follow these rules.', '', ...rules, ...COMMIT_RULES, ''].join('\n'));
  if (gotchas.length) appendFileSync(join(dir, 'AGENTS.md'), ['', '## Gotchas', '', ...gotchas.map((g) => `- ${g.path}: ${g.text}`), ''].join('\n'));
  writeFileSync(join(dir, 'CLAUDE.md'), '@AGENTS.md\n');
}
