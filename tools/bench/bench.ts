import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { cloneRepo } from './clone-repo.ts';
import { loadTask } from './load-task.ts';
import { prepareRepo, type Arm } from './prepare-repo.ts';
import { runAgent } from './run-agent.ts';
import { runSuper } from './run-super.ts';
import { scoreRun } from './score-run.ts';
import { summarize, type Row } from './summarize.ts';

const root = join(import.meta.dirname, '../..');
const tasksDir = join(import.meta.dirname, 'tasks');
const { values } = parseArgs({
  options: {
    tasks: { type: 'string' },
    arms: { type: 'string', default: 'A,B' },
    repeats: { type: 'string', default: '1' },
    model: { type: 'string', default: 'sonnet' },
    budget: { type: 'string', default: '5' },
    'max-run': { type: 'string', default: '2' },
    timeout: { type: 'string', default: '20' },
    label: { type: 'string', default: 'run' },
    keep: { type: 'boolean', default: false },
    caveman: { type: 'string', default: process.env['CAVEMAN_DIR'] ?? '' },
  },
});

const tasks = values.tasks ? values.tasks.split(',') : readdirSync(tasksDir).sort();
const arms = values.arms.split(',') as Arm[];
const budget = Number(values.budget);
const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
const outDir = join(import.meta.dirname, 'results');
const file = join(outDir, `${stamp}-${values.label}.jsonl`);
const traces = join(outDir, 'traces', `${stamp}-${values.label}`);
mkdirSync(traces, { recursive: true });
const mumble = join(root, 'packages/mumble');
const hooks = join(root, 'packages/gate');
if (arms.some((a) => /[MU]/.test(a)) && !existsSync(join(mumble, 'bundle/claude-hook.js'))) throw new Error('build mumble first: pnpm nx build @eskwisit/mumble');

if (arms.some((a) => a.includes('C')) && !existsSync(join(values.caveman, '.claude-plugin/plugin.json'))) throw new Error('give the caveman clone: --caveman <dir> or CAVEMAN_DIR');

const auth = JSON.parse(execFileSync('claude', ['auth', 'status'], { encoding: 'utf8' })) as { authMethod?: string; subscriptionType?: string };
const account = `${auth.authMethod ?? 'unknown'}, ${auth.subscriptionType ?? 'plan unknown'}`;
console.log(`Account: ${account}`);

const rows: Row[] = [];
let spent = 0;
outer: for (let repeat = 1; repeat <= Number(values.repeats); repeat++) {
  for (const task of tasks) {
    for (const arm of arms) {
      if (spent >= budget) break;
      const t = loadTask(tasksDir, task);
      const dir = t.base ? cloneRepo(root, t.base, arm) : prepareRepo(root, arm, t);
      let run: Awaited<ReturnType<typeof runAgent>>;
      try {
        const trace = join(traces, `${task}-${arm}-${repeat}.jsonl`);
        const pluginDirs = [...(/[MU]/.test(arm) ? [mumble] : []), ...(arm.includes('C') ? [values.caveman] : []), ...(arm.includes('B') && !t.base ? [hooks] : [])];
        const voice = arm.includes('U') ? 'ultra' : undefined;
        const env = arm.includes('C') ? { CAVEMAN_DEFAULT_MODE: 'caveman' } : undefined;
        const agentOpts = { model: values.model, maxUsd: Math.min(Number(values['max-run']), budget - spent), timeoutMin: Number(values.timeout), pluginDirs, trace, voice, env };
        run = arm.includes('S') ? await runSuper(dir, t.prompt, agentOpts) : await runAgent(dir, t.prompt, agentOpts);
        const score = scoreRun(dir, t, run.reply);
        const replyWords = run.reply?.split(/\s+/).filter(Boolean).length ?? 0;
        const row = { at: new Date().toISOString(), task, arm, repeat, ...run, replyWords, ...score };
        rows.push(row);
        spent += run.costUsd;
        appendFileSync(file, `${JSON.stringify(row)}\n`);
        console.log(`${task} ${arm} #${repeat}: solved ${score.hiddenFail === 0 && score.hiddenPass > 0}, suite ${score.testsOk && score.lintOk}, findings ${score.findings}, commit errors ${score.commitErrors}, $${run.costUsd.toFixed(3)}${run.error ? `, error: ${run.error}` : ''}${values.keep ? `, ${dir}` : ''}`);
      } finally {
        if (!values.keep) rmSync(dir, { recursive: true, force: true });
      }
      if (run.error && /hit your .*limit|rate limit/i.test(run.error)) {
        console.error('Usage limit: the benchmark stops.');
        break outer;
      }
    }
  }
}

const table = summarize(rows);
writeFileSync(file.replace(/\.jsonl$/, '.txt'), `# Benchmark ${stamp} ${values.label}\n\nAccount: ${account}.\n\nSpent: $${spent.toFixed(2)} of $${budget}.\n\n${table}\n`);
console.log(`\n${table}\n\nSpent: $${spent.toFixed(2)} of $${budget}. Results: ${file}`);
