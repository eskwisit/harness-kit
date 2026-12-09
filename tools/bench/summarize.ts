/** One result line of the benchmark: one task, one arm, one run. */
export type Row = {
  task: string;
  arm: string;
  model: string;
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  turns: number;
  durationMs: number;
  error?: string;
  hiddenPass: number;
  hiddenFail: number;
  testsOk: boolean;
  lintOk: boolean;
  findings: number;
  commits: number;
  commitErrors: number;
  uncommitted: number;
  replyWords?: number;
};

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pct = (xs: boolean[]) => `${Math.round(mean(xs.map(Number)) * 100)}%`;
const ratio = (xs: boolean[]) => `${xs.filter(Boolean).length}/${xs.length}`;
const solved = (r: Row) => !r.error && r.hiddenFail === 0 && r.hiddenPass > 0;
const suite = (r: Row) => r.testsOk && r.lintOk;
const clean = (r: Row) => r.findings === 0 && (r.arm.includes('S') || (r.commits > 0 && r.commitErrors === 0 && r.uncommitted === 0));

function line(label: string, all: Row[]): string {
  const rows = all.filter((r) => !r.error);
  const cells = [
    label,
    String(rows.length),
    String(all.length - rows.length),
    ratio(rows.map(solved)),
    ratio(rows.map(suite)),
    pct(rows.map(clean)),
    mean(rows.map((r) => r.findings)).toFixed(1),
    mean(rows.map((r) => r.commitErrors)).toFixed(1),
    `$${mean(rows.map((r) => r.costUsd)).toFixed(3)}`,
    `${Math.round(mean(rows.map((r) => r.inputTokens)) / 1000)}k`,
    String(Math.round(mean(rows.map((r) => r.outputTokens)))),
    String(Math.round(mean(rows.map((r) => r.replyWords ?? 0)))),
    mean(rows.map((r) => r.turns)).toFixed(1),
    `${(mean(rows.map((r) => r.durationMs)) / 60_000).toFixed(1)}m`,
  ];
  return `| ${cells.join(' | ')} |`;
}

/**
 * Makes a Markdown table of the results: one line for each arm, then one line for each task and arm.
 * Solved: the hidden tests pass, as runs solved / runs. Suite: the tests and the type check of the repo pass after the run. Clean: no rule finding, at least one commit, valid commit messages and no change left.
 * An S arm makes no commit, so for it Clean is only: no rule finding.
 * A run with an error counts only in Errors, not in the rates.
 * @param rows - The result lines.
 * @returns The table, with the models of the runs.
 */
export function summarize(rows: Row[]): string {
  const head = ['| Arm | Runs | Errors | Solved | Suite | Clean | Findings | Commit errors | Cost | Input | Output | Reply words | Turns | Time |', '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |'];
  const arms = [...new Set(rows.map((r) => r.arm))].sort();
  const tasks = [...new Set(rows.map((r) => r.task))].sort();
  const byArm = arms.map((a) => line(`**${a}**`, rows.filter((r) => r.arm === a)));
  const byTask = tasks.flatMap((t) => arms.map((a) => line(`${a} ${t}`, rows.filter((r) => r.arm === a && r.task === t))));
  const models = [...new Set(rows.map((r) => r.model))].join(', ');
  return [...head, ...byArm, ...byTask, '', `Models: ${models}`].join('\n');
}
