import { spawn } from 'node:child_process';

/** The usage of one agent run, from the JSON result of `claude -p`. */
export type AgentRun = {
  model: string;
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  turns: number;
  durationMs: number;
  error?: string;
};

/** The options of one agent run. */
export type AgentOptions = { model: string; maxUsd: number; timeoutMin: number };

const TOOLS = 'Read,Edit,Write,Glob,Grep,Bash';

type Usage = { input_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number; output_tokens?: number };
type Result = { result?: string; is_error?: boolean; num_turns?: number; duration_ms?: number; total_cost_usd?: number; usage?: Usage; modelUsage?: Record<string, unknown> };

/**
 * Reads the JSON result of `claude -p --output-format json`.
 * @param out - The standard output of the run.
 * @param err - The error output of the run.
 * @returns The usage, or a run with an error when the output is not JSON.
 */
export function parseRun(out: string, err: string): AgentRun {
  try {
    const r = JSON.parse(out) as Result;
    const u = r.usage ?? {};
    return {
      model: Object.keys(r.modelUsage ?? {}).join(',') || 'unknown',
      costUsd: r.total_cost_usd ?? 0,
      inputTokens: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
      outputTokens: u.output_tokens ?? 0,
      turns: r.num_turns ?? 0,
      durationMs: r.duration_ms ?? 0,
      ...(r.is_error ? { error: (r.result ?? 'error').slice(0, 300) } : {}),
    };
  } catch {
    return { model: 'unknown', costUsd: 0, inputTokens: 0, outputTokens: 0, turns: 0, durationMs: 0, error: `${out}\n${err}`.trim().slice(-300) };
  }
}

/**
 * Runs Claude Code on one task, without the user settings, the user plugins and the MCP servers.
 * @param dir - The repo folder.
 * @param prompt - The task.
 * @param opts - The model, the cost limit and the time limit.
 * @returns The usage of the run.
 */
export function runAgent(dir: string, prompt: string, opts: AgentOptions): Promise<AgentRun> {
  const args = ['-p', prompt, '--model', opts.model, '--output-format', 'json', '--setting-sources', 'project,local', '--strict-mcp-config', '--no-session-persistence', '--permission-mode', 'dontAsk', '--allowedTools', TOOLS, '--max-budget-usd', String(opts.maxUsd)];
  return new Promise((resolve) => {
    const child = spawn('claude', args, { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => child.kill('SIGTERM'), opts.timeoutMin * 60_000);
    child.stdout.on('data', (d: Buffer) => (out += d.toString()));
    child.stderr.on('data', (d: Buffer) => (err += d.toString()));
    child.on('error', (e) => resolve(parseRun('', String(e))));
    child.on('close', () => {
      clearTimeout(timer);
      resolve(parseRun(out, err));
    });
  });
}
