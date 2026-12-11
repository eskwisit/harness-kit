import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { validate } from '@eskwisit/commit';
import { detect, load, snapshot, type Profile } from '@eskwisit/core';
import { runChecks } from '@eskwisit/gate';
import type { Task } from './load-task.ts';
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

const sh = (dir: string, cmd: string) => spawnSync(cmd, { cwd: dir, shell: true, encoding: 'utf8', timeout: 600_000, env: { ...process.env, NX_DAEMON: 'false', NX_NO_CLOUD: 'true' } });
const count = (text: string, key: string) => Number(new RegExp(`^ℹ ${key} (\\d+)`, 'm').exec(text)?.[1] ?? 0);

function profileOf(dir: string): Profile {
  const base = detect(dir);
  return { ...base, ...BENCH_PROFILE, root: dir, commit: { ...base.commit, ...BENCH_PROFILE.commit, scopes: [...BENCH_PROFILE.commit.scopes] }, checks: [...BENCH_PROFILE.checks] } as Profile;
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

function hiddenOf(dir: string, task: Task): { hiddenPass: number; hiddenFail: number } {
  mkdirSync(dirname(join(dir, task.hiddenTo)), { recursive: true });
  copyFileSync(join(task.dir, 'hidden.test.ts'), join(dir, task.hiddenTo));
  const hidden = sh(dir, task.run);
  const out = `${hidden.stdout}${hidden.stderr}`;
  return { hiddenPass: count(out, 'pass'), hiddenFail: count(out, 'fail') || (hidden.status === 0 ? 0 : 1) };
}

/**
 * Scores a reply against the facts of a task.
 * @param facts - The regexes. Each one must match the reply, without regard to case.
 * @param reply - The final reply of the agent.
 * @returns The number of facts that the reply has and the number that it does not have.
 */
export function factsOf(facts: string[], reply: string): { hiddenPass: number; hiddenFail: number } {
  const hits = facts.filter((f) => new RegExp(f, 'i').test(reply)).length;
  return { hiddenPass: hits, hiddenFail: facts.length - hits };
}

/**
 * Scores the work of the agent: the rule findings, the commits, the size of the change, the checks and the hidden tests.
 * A fixture task uses the fixed profile of the fixture. A task in a clone uses the harness.json of the clone.
 * @param dir - The repo folder after the run.
 * @param task - The task. Its `hidden.test.ts` goes into the repo only after the run.
 * @param reply - The final reply of the agent, for a task with facts.
 * @returns The score.
 */
export function scoreRun(dir: string, task: Task, reply = ''): Score {
  const profile = task.base ? { ...load(dir), base: BASE } : profileOf(dir);
  const { byCheck: findingsByCheck, details } = findingsOf(profile);
  const uncommitted = sh(dir, 'git status --porcelain').stdout.split('\n').filter(Boolean).length;
  const stat = sh(dir, `git diff --shortstat ${BASE}`).stdout;
  const changedLines = [...stat.matchAll(/(\d+) (insertion|deletion)/g)].reduce((n, m) => n + Number(m[1]), 0);
  const testsOk = sh(dir, task.test ?? BENCH_PROFILE.commands.test).status === 0;
  const lintOk = sh(dir, task.lint ?? BENCH_PROFILE.commands.lint).status === 0;
  return {
    ...(task.facts ? factsOf(task.facts, reply) : hiddenOf(dir, task)),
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
