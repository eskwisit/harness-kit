import { spawn } from 'node:child_process';
import { DEFAULT_MODELS, type Role } from '@eskwisit/harness';

export type Host = 'claude' | 'pi';
export type Run = { code: number; text: string; cost?: number };

const READ_CLAUDE = ['Read', 'Glob', 'Grep', 'Bash(git diff:*)', 'Bash(git log:*)', 'Bash(git status:*)', 'Bash(hk context:*)'];
const WRITE_CLAUDE = ['Edit', 'Write', 'Bash(hk gate:*)', 'Bash(hk ste:*)'];

export function model(host: Host, role: Role, override?: Record<string, string>): string {
  return override?.[role.id] ?? override?.[role.tier] ?? DEFAULT_MODELS[host][role.tier];
}

export function argv(host: Host, role: Role, system: string, prompt: string, m: string): string[] {
  const writes = role.write.length > 0;
  if (host === 'claude') {
    const tools = writes ? [...READ_CLAUDE, ...WRITE_CLAUDE] : READ_CLAUDE;
    return ['claude', '-p', '--model', m, '--system-prompt', system, '--permission-mode', 'dontAsk', '--allowedTools', tools.join(','), '--output-format', 'json', '--no-session-persistence', prompt];
  }
  const tools = writes ? 'read,bash,edit,write,grep,find,ls' : 'read,grep,find,ls,bash';
  return ['pi', '--no-session', '--no-context-files', '--no-skills', '--no-prompt-templates', '--no-extensions', '--model', m, '--system-prompt', system, '--tools', tools, '--mode', 'json', prompt];
}

export function launch(cmd: string[], cwd: string, env: NodeJS.ProcessEnv, timeoutMs: number): Promise<Run> {
  return new Promise((resolve) => {
    const [bin = '', ...args] = cmd;
    const child = spawn(bin, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => child.kill('SIGTERM'), timeoutMs);
    child.stdout.on('data', (d: Buffer) => (out += d.toString()));
    child.stderr.on('data', (d: Buffer) => (err += d.toString()));
    child.on('error', (e) => {
      clearTimeout(timer);
      resolve({ code: 127, text: String(e) });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const r = parse(bin as Host, out, err);
      resolve({ code: r.error ? code || 1 : (code ?? 1), text: r.text, cost: r.cost });
    });
  });
}

export function parse(host: Host, out: string, err: string): { text: string; cost?: number; error?: string } {
  try {
    if (host === 'claude') {
      const r = JSON.parse(out) as { result?: string; total_cost_usd?: number; is_error?: boolean };
      return { text: r.result ?? '', cost: r.total_cost_usd, ...(r.is_error ? { error: r.result ?? 'error' } : {}) };
    }
    return lastAssistant(out);
  } catch {
    return { text: `${out}\n${err}`.trim().split('\n').slice(-20).join('\n') };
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
