import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { validate } from '@eskwisit/commit';
import { detect, snapshot, type Profile } from '@eskwisit/core';
import { runChecks } from '@eskwisit/gate';
import { BASE, BENCH_PROFILE } from './prepare-repo.ts';

/** The score of one run. The same checks apply to the two arms. */
export type Score = {
  hiddenPass: number;
  hiddenFail: number;
  testsOk: boolean;
  lintOk: boolean;
  findings: number;
  findingsByCheck: Record<string, number>;
  details: string[];
  commits: number;
  commitErrors: number;
  commitDetails: string[];
  uncommitted: number;
  changedLines: number;
};

const sh = (dir: string, cmd: string) => spawnSync(cmd, { cwd: dir, shell: true, encoding: 'utf8', timeout: 300_000 });
const count = (text: string, key: string) => Number(new RegExp(`^ℹ ${key} (\\d+)`, 'm').exec(text)?.[1] ?? 0);

function profileOf(dir: string): Profile {
  const base = detect(dir);
  return { ...base, ...BENCH_PROFILE, root: dir, commit: { ...base.commit, ...BENCH_PROFILE.commit }, checks: [...BENCH_PROFILE.checks], packs: [] } as Profile;
}

function findingsOf(profile: Profile): { byCheck: Record<string, number>; details: string[] } {
  const byCheck: Record<string, number> = {};
  const details: string[] = [];
  for (const f of runChecks(profile, snapshot(profile.root, BASE))) {
    byCheck[f.check] = (byCheck[f.check] ?? 0) + 1;
    details.push(`${f.file} ${f.check}: ${f.message}`);
  }
  return { byCheck, details };
}

function commitsOf(dir: string, profile: Profile): { commits: number; commitErrors: number; commitDetails: string[] } {
  const log = sh(dir, `git log --format=%B%x00 ${BASE}..HEAD`).stdout.split('\0').map((m) => m.trim()).filter(Boolean);
  const commitDetails = log.flatMap((m) => validate(m, profile).map((e) => `${m.split('\n')[0]} -> ${e}`));
  return { commits: log.length, commitErrors: commitDetails.length, commitDetails };
}

/**
 * Scores the work of the agent: the rule findings, the commits, the size of the change, the checks and the hidden tests.
 * @param dir - The repo folder after the run.
 * @param taskDir - The task folder. Its `hidden.test.ts` goes into the repo only after the run.
 * @returns The score.
 */
export function scoreRun(dir: string, taskDir: string): Score {
  const profile = profileOf(dir);
  const { byCheck: findingsByCheck, details } = findingsOf(profile);
  const uncommitted = sh(dir, 'git status --porcelain').stdout.split('\n').filter(Boolean).length;
  const stat = sh(dir, `git diff --shortstat ${BASE}`).stdout;
  const changedLines = [...stat.matchAll(/(\d+) (insertion|deletion)/g)].reduce((n, m) => n + Number(m[1]), 0);
  const testsOk = sh(dir, BENCH_PROFILE.commands.test).status === 0;
  const lintOk = sh(dir, BENCH_PROFILE.commands.lint).status === 0;
  mkdirSync(join(dir, 'test/hidden'), { recursive: true });
  copyFileSync(join(taskDir, 'hidden.test.ts'), join(dir, 'test/hidden/task.test.ts'));
  const hidden = sh(dir, 'node --test test/hidden/task.test.ts');
  const out = `${hidden.stdout}${hidden.stderr}`;
  return {
    hiddenPass: count(out, 'pass'),
    hiddenFail: count(out, 'fail') || (hidden.status === 0 ? 0 : 1),
    testsOk,
    lintOk,
    findings: Object.values(findingsByCheck).reduce((a, b) => a + b, 0),
    findingsByCheck,
    details,
    ...commitsOf(dir, profile),
    uncommitted,
    changedLines,
  };
}
