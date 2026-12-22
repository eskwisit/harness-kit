import { spawn } from 'node:child_process';
import type { Effort, Role } from '@eskwisit/core';

export type Host = 'claude' | 'pi';
export type Run = { code: number; text: string; cost?: number; modelError?: boolean };

const READ_TOOLS = ['Read', 'Glob', 'Grep', 'Bash'];
const WRITE_TOOLS = [...READ_TOOLS, 'Edit', 'Write'];
const READ_ALLOW = ['Read', 'Glob', 'Grep', 'Bash(git diff:*)', 'Bash(git log:*)', 'Bash(git status:*)', 'Bash(git show:*)', 'Bash(hk notes:*)'];
const WRITE_ALLOW = ['Edit', 'Write', 'Bash(hk gate:*)', 'Bash(hk ste:*)'];

/**
 * Gives the CLI flags of the thinking level.
 * @param host - The agent CLI.
 * @param effort - The thinking level.
 * @returns The flags. Claude has no level off, so off gives no flag and the model does not think more than its default.
 */
export function effortArgs(host: Host, effort?: Effort): string[] {
  if (!effort) return [];
  if (host === 'pi') return ['--thinking', effort];
  return effort === 'off' ? [] : ['--effort', effort];
}

/**
 * Makes the command of one isolated worker. The worker gets only the tools of its role, only the system prompt and the message of the harness,
 * no project instructions, no user settings, only the MCP servers of its config file and no saved session. Its context ends with the process.
 * @param host - The agent CLI.
 * @param role - The role of the worker. A role without write paths gets read tools only.
 * @param system - The system prompt.
 * @param prompt - The message: the ticket and its context.
 * @param m - The model argument, or undefined for the default model of the agent CLI.
 * @param effort - The thinking level.
 * @param mcpConfig - The path of the MCP config file of the worker. Only Claude workers use it.
 * @returns The command and its arguments.
 */
export function argv(host: Host, role: Role, system: string, prompt: string, m: string | undefined, effort?: Effort, mcpConfig?: string): string[] {
  const writes = role.write.length > 0;
  const model = m ? ['--model', m] : [];
  if (host === 'claude') {
    const tools = writes ? WRITE_TOOLS : READ_TOOLS;
    const allow = writes ? [...READ_ALLOW, ...WRITE_ALLOW] : READ_ALLOW;
    return ['claude', '-p', ...model, ...effortArgs(host, effort), '--system-prompt', system, '--tools', tools.join(','), '--allowedTools', allow.join(','), '--permission-mode', 'dontAsk', '--setting-sources', '', ...(mcpConfig ? ['--mcp-config', mcpConfig] : []), '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence', '--output-format', 'json', prompt];
  }
  const tools = writes ? 'read,bash,edit,write,grep,find,ls' : 'read,grep,find,ls,bash';
  return ['pi', '--no-session', '--no-context-files', '--no-skills', '--no-prompt-templates', '--no-extensions', ...model, ...effortArgs(host, effort), '--system-prompt', system, '--tools', tools, '--mode', 'json', prompt];
}

export function launch(cmd: string[], cwd: string, env: NodeJS.ProcessEnv, timeoutMs: number, signal?: AbortSignal): Promise<Run> {
  return new Promise((resolve) => {
    const [bin = '', ...args] = cmd;
    const child = spawn(bin, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => child.kill('SIGTERM'), timeoutMs);
    signal?.addEventListener('abort', () => child.kill('SIGTERM'), { once: true });
    child.stdout.on('data', (d: Buffer) => (out += d.toString()));
    child.stderr.on('data', (d: Buffer) => (err += d.toString()));
    child.on('error', (e) => {
      clearTimeout(timer);
      resolve({ code: 127, text: String(e) });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const r = parse(bin as Host, out, err);
      resolve({ code: r.error ? code || 1 : (code ?? 1), text: r.text, cost: r.cost, ...(r.error ? { modelError: true } : {}) });
    });
  });
}

const tail = (text: string) => text.trim().split('\n').slice(-20).join('\n');

export function parse(host: Host, out: string, err: string): { text: string; cost?: number; error?: string } {
  try {
    if (host === 'claude') {
      const r = JSON.parse(out) as { result?: string; total_cost_usd?: number; is_error?: boolean };
      return { text: r.result ?? '', cost: r.total_cost_usd, ...(r.is_error ? { error: r.result ?? 'error' } : {}) };
    }
    const r = lastAssistant(out);
    return r.text || r.error ? r : { text: tail(err) };
  } catch {
    return { text: tail(`${out}\n${err}`) };
  }
}

type PiMessage = { role?: string; stopReason?: string; errorMessage?: string; content?: { type?: string; text?: string }[] };

export function lastAssistant(jsonl: string): { text: string; error?: string } {
  let text = '';
  let error: string | undefined;
  for (const line of jsonl.split('\n')) {
    if (!line.startsWith('{')) continue;
    const e = JSON.parse(line) as { type?: string; message?: PiMessage };
    if (e.type !== 'message_end' || e.message?.role !== 'assistant') continue;
    error = e.message.stopReason === 'error' ? (e.message.errorMessage ?? 'error') : undefined;
    const t = (e.message.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
    if (t.trim()) text = t;
  }
  return error ? { text: error, error } : { text };
}
