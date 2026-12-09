import { execFileSync, spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AgentOptions, AgentRun } from './run-agent.ts';

type Result = { total_cost_usd?: number; num_turns?: number; duration_ms?: number; is_error?: boolean; result?: string; usage?: Record<string, number>; modelUsage?: Record<string, unknown> };

/**
 * Adds the results of all worker runs of `hk run`.
 * @param log - The log of the claude wrapper: one JSON result for each worker run.
 * @returns The usage of all workers together.
 */
export function sumWorkers(log: string): AgentRun {
  const runs = log.split('\n').filter((l) => l.startsWith('{')).flatMap((l) => {
    try {
      return [JSON.parse(l) as Result];
    } catch {
      return [];
    }
  });
  const sum = (f: (r: Result) => number) => runs.reduce((n, r) => n + f(r), 0);
  const u = (r: Result, k: string) => r.usage?.[k] ?? 0;
  return {
    model: [...new Set(runs.flatMap((r) => Object.keys(r.modelUsage ?? {})))].join(',') || 'unknown',
    costUsd: sum((r) => r.total_cost_usd ?? 0),
    inputTokens: sum((r) => u(r, 'input_tokens') + u(r, 'cache_creation_input_tokens') + u(r, 'cache_read_input_tokens')),
    outputTokens: sum((r) => u(r, 'output_tokens')),
    turns: sum((r) => r.num_turns ?? 0),
    durationMs: sum((r) => r.duration_ms ?? 0),
    ...(runs.length ? {} : { error: 'no worker ran' }),
  };
}

/**
 * Gives the task to one superagent ticket and runs `hk run` with Claude Code. A wrapper in front of `claude` keeps the result of each worker run.
 * The workers cannot commit: `hk run` puts the proved change in the checkout without a commit.
 * @param dir - The repo folder with hk.
 * @param prompt - The task.
 * @param opts - The model, the time limit and the trace file.
 * @returns The usage of all worker runs.
 */
export async function runSuper(dir: string, prompt: string, opts: AgentOptions): Promise<AgentRun> {
  const bin = mkdtempSync(join(tmpdir(), 'hk-bench-bin-'));
  const log = join(bin, 'runs.jsonl');
  const real = execFileSync('sh', ['-c', 'command -v claude'], { encoding: 'utf8' }).trim();
  writeFileSync(join(bin, 'claude'), `#!/bin/sh\nout=$(mktemp)\n"${real}" "$@" > "$out"\ncode=$?\ncat "$out"\n{ tr -d '\\n' < "$out"; echo; } >> "${log}"\nrm -f "$out"\nexit $code\n`);
  chmodSync(join(bin, 'claude'), 0o755);
  const env = { ...process.env, PATH: `${bin}:${process.env['PATH'] ?? ''}`, XDG_CONFIG_HOME: bin, HK_HOST: 'claude' };
  const hk = (args: string[]) => execFileSync('pnpm', ['hk', ...args], { cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  hk(['ticket', 'add', '--role', 'implementer', '--goal', prompt.replace(/\s*Commit your change when you are done\.?/, '')]);
  const out = await new Promise<string>((resolve) => {
    const child = spawn('pnpm', ['hk', 'run', '--host', 'claude', '--parallel', '1', '--retries', '1', '--timeout', String(opts.timeoutMin)], { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let text = '';
    child.stdout.on('data', (d: Buffer) => (text += d.toString()));
    child.stderr.on('data', (d: Buffer) => (text += d.toString()));
    child.on('close', () => resolve(text));
  });
  const runs = existsSync(log) ? readFileSync(log, 'utf8') : '';
  if (opts.trace) writeFileSync(opts.trace, `${runs}\n${out}`);
  rmSync(bin, { recursive: true, force: true });
  const usage = sumWorkers(runs);
  return /proved|landed|done/.test(out) ? usage : { ...usage, error: usage.error ?? out.trim().split('\n').slice(-3).join(' | ').slice(0, 300) };
}
