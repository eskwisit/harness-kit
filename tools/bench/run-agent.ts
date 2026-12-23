import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** The usage of one agent run, from the result line of `claude -p`. */
export type AgentRun = {
  model: string;
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  turns: number;
  durationMs: number;
  error?: string;
  reply?: string;
};

/** The options of one agent run. */
export type AgentOptions = { model?: string; maxUsd: number; timeoutMin: number; pluginDirs?: string[]; trace?: string; voice?: string; env?: Record<string, string> };

const TOOLS = 'Read,Edit,Write,Glob,Grep,Bash';

type Usage = { input_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number; output_tokens?: number };
type Result = { type?: string; result?: string; is_error?: boolean; num_turns?: number; duration_ms?: number; total_cost_usd?: number; usage?: Usage; modelUsage?: Record<string, unknown> };

const failed = (text: string): AgentRun => ({ model: 'unknown', costUsd: 0, inputTokens: 0, outputTokens: 0, turns: 0, durationMs: 0, error: text.trim().slice(-300) });

/**
 * Reads the result of `claude -p`: one JSON object, or the last `result` line of a stream.
 * @param out - The standard output of the run.
 * @param err - The error output of the run.
 * @returns The usage, or a run with an error when no result is found.
 */
export function parseRun(out: string, err: string): AgentRun {
  const lines = out.trim().split('\n').reverse();
  const line = lines.find((l) => l.startsWith('{') && /"type":\s*"result"/.test(l)) ?? (lines.length === 1 ? lines[0] : undefined);
  if (!line) return failed(`${out}\n${err}`);
  try {
    const r = JSON.parse(line) as Result;
    const u = r.usage ?? {};
    return {
      model: Object.keys(r.modelUsage ?? {}).join(',') || 'unknown',
      costUsd: r.total_cost_usd ?? 0,
      inputTokens: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
      outputTokens: u.output_tokens ?? 0,
      turns: r.num_turns ?? 0,
      durationMs: r.duration_ms ?? 0,
      ...(r.result && !r.is_error ? { reply: r.result } : {}),
      ...(r.is_error ? { error: (r.result ?? 'error').slice(0, 300) } : {}),
    };
  } catch {
    return failed(`${out}\n${err}`);
  }
}

/**
 * Runs Claude Code on one task, without the user settings, the user plugins and the MCP servers.
 * Each run gets an empty config folder, so the plugins start with their default values.
 * @param dir - The repo folder.
 * @param prompt - The task.
 * @param opts - The model, the limits, the plugins to load and the trace file.
 * @returns The usage of the run.
 */
export function runAgent(dir: string, prompt: string, opts: AgentOptions): Promise<AgentRun> {
  const plugins = (opts.pluginDirs ?? []).flatMap((p) => ['--plugin-dir', p]);
  const args = ['-p', prompt, ...(opts.model ? ['--model', opts.model] : []), '--output-format', 'stream-json', '--verbose', '--include-hook-events', '--setting-sources', 'project,local', '--strict-mcp-config', '--no-session-persistence', '--permission-mode', 'dontAsk', '--allowedTools', TOOLS, '--max-budget-usd', String(opts.maxUsd), ...plugins];
  const config = mkdtempSync(join(tmpdir(), 'hk-bench-config-'));
  if (opts.voice) {
    mkdirSync(join(config, 'mumble'));
    writeFileSync(join(config, 'mumble/config.json'), JSON.stringify({ voice: opts.voice }));
  }
  return new Promise((resolve) => {
    const child = spawn('claude', args, { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...opts.env, XDG_CONFIG_HOME: config } });
    let out = '';
    let err = '';
    const timer = setTimeout(() => child.kill('SIGTERM'), opts.timeoutMin * 60_000);
    child.stdout.on('data', (d: Buffer) => (out += d.toString()));
    child.stderr.on('data', (d: Buffer) => (err += d.toString()));
    const done = (run: AgentRun) => {
      clearTimeout(timer);
      if (opts.trace) writeFileSync(opts.trace, out);
      rmSync(config, { recursive: true, force: true });
      resolve(run);
    };
    child.on('error', (e) => done(parseRun('', String(e))));
    child.on('close', () => done(parseRun(out, err)));
  });
}
