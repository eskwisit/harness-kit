import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { hookEnv } from './hook-env.ts';

type Part = { type?: string; text?: string };
type Event = { toolName?: string; toolCallId?: string; input?: Record<string, unknown>; content?: Part[]; systemPrompt?: string; messageType?: string };
type Ui = { select?: (title: string, options: string[], opts?: Record<string, unknown>) => Promise<string | undefined>; confirm?: (title: string, message: string) => Promise<boolean>; notify?: (text: string, kind: string) => void };
type Ctx = { cwd?: string; ui?: Ui };
type Output = { decision?: string; reason?: string; systemMessage?: string; hookSpecificOutput?: { permissionDecision?: string; permissionDecisionReason?: string; additionalContext?: string } };
type Pi = {
  on: (event: string, handler: (event: Event, ctx: Ctx) => unknown) => void;
  sendUserMessage?: (text: string, options?: { deliverAs?: string }) => unknown;
  sendMessage?: (message: { customType: string; content: string; display: boolean }, options?: { triggerTurn?: boolean; deliverAs?: string }) => unknown;
  exec?: (command: string, args: string[], options?: { cwd?: string; timeout?: number }) => Promise<{ stdout: string; stderr: string; code: number }>;
  registerCommand?: (name: string, def: { description: string; handler: (args: string, ctx: Ctx) => Promise<void> }) => void;
};

const TOOL_NAMES: Record<string, string> = { bash: 'Bash', read: 'Read', edit: 'Edit', write: 'Write', subagent: 'Task' };
const STOP_TIMEOUT = 28_000;
const TOOL_TIMEOUT = 10_000;

/**
 * Gives the input of `hk hook` for one tool event of the desktop app or the pi CLI.
 * @param event - The hook event name of `hk hook`.
 * @param session - The session id.
 * @param e - The tool event.
 * @returns The hook input.
 */
export function hookInput(event: string, session: string, e: Event = {}): Record<string, unknown> {
  const name = String(e.toolName ?? '');
  const input = { ...e.input };
  const file = input['file_path'] ?? input['path'];
  if (file !== undefined) input['file_path'] = file;
  const response = e.content?.map((p) => p.text ?? '').join('\n');
  return { hook_event_name: event, session_id: session, tool_name: TOOL_NAMES[name] ?? name, tool_input: input, ...(e.toolCallId ? { tool_use_id: e.toolCallId } : {}), ...(response ? { tool_response: response } : {}) };
}

/**
 * Gives the path of the hk program of the repo, or null when the repo has none.
 * @param root - The project folder.
 * @returns The path of node_modules/.bin/hk, or null.
 */
export function hkBin(root: string): string | null {
  const bin = join(root, 'node_modules', '.bin', 'hk');
  return existsSync(bin) ? bin : null;
}

type Run = { stdout: string; stderr: string; code: number };

async function runHk(root: string, args: string[], stdin: string, timeout: number): Promise<Run | null> {
  const bin = hkBin(root);
  if (!bin) return null;
  const env = await hookEnv();
  return new Promise((done) => {
    const child = execFile(bin, args, { cwd: root, env, timeout, maxBuffer: 1 << 20 }, (err, stdout, stderr) => {
      done({ stdout, stderr, code: err ? Number(err.code) || 1 : 0 });
    });
    child.stdin?.on('error', () => undefined);
    child.stdin?.end(stdin);
  });
}

async function runHook(root: string, input: Record<string, unknown>, timeout: number): Promise<Output | null> {
  const out = (await runHk(root, ['hook'], JSON.stringify(input), timeout))?.stdout.trim();
  try {
    return out ? (JSON.parse(out) as Output) : null;
  } catch {
    return null;
  }
}

const context = (out: Output | null) => out?.hookSpecificOutput?.additionalContext ?? '';

const tell = (ctx: Ctx, out: Output | null) => void (out?.systemMessage && ctx.ui?.notify?.(out.systemMessage, 'info'));

async function allowed(ctx: Ctx, question: string): Promise<boolean> {
  const ui = ctx.ui;
  if (ui?.select) return (await ui.select(question, ['Yes', 'No'])) === 'Yes';
  return Boolean(await ui?.confirm?.('hk: approval', question));
}

async function onToolCall(root: string, session: string, e: Event, ctx: Ctx) {
  const res = await runHook(root, hookInput('PreToolUse', session, e), TOOL_TIMEOUT);
  tell(ctx, res);
  const out = res?.hookSpecificOutput;
  if (!out?.permissionDecision) return undefined;
  const reason = out.permissionDecisionReason ?? 'hk stopped this tool call.';
  if (out.permissionDecision === 'ask' && (await allowed(ctx, reason))) return undefined;
  return { block: true, reason };
}

async function onToolResult(root: string, session: string, e: Event, ctx: Ctx) {
  const res = await runHook(root, hookInput('PostToolUse', session, e), TOOL_TIMEOUT);
  tell(ctx, res);
  const text = context(res);
  return text ? { content: [...(e.content ?? []), { type: 'text', text }] } : undefined;
}

async function onCommand(root: string, args: string, ctx: Ctx) {
  const r = await runHk(root, args.trim().split(/\s+/).filter(Boolean), '', 300_000);
  if (!r) return void ctx.ui?.notify?.('hk: this project has no node_modules/.bin/hk.', 'warning');
  ctx.ui?.notify?.(`${r.stdout}${r.stderr}`.trim().slice(-1500) || `hk exited with code ${r.code}`, r.code ? 'error' : 'info');
}

/**
 * The agent extension of hk for the desktop app and the pi CLI: it runs `hk hook` of the repo at the start of a session, and at each tool call, tool result, request and end of turn.
 * @param pi - The pi ExtensionAPI.
 */
export default function hkExtension(pi: Pi): void {
  let session = `pi-${process.pid}-${Date.now()}`;
  let own = false;
  let started: Promise<string> = Promise.resolve('');
  let rules: Promise<string> = Promise.resolve('');
  const root = (ctx?: Ctx) => ctx?.cwd ?? process.cwd();
  pi.on('session_start', (_e, ctx) => {
    session = `pi-${process.pid}-${Date.now()}`;
    started = runHook(root(ctx), hookInput('SessionStart', session), STOP_TIMEOUT).then(context);
    rules = runHk(root(ctx), ['rules'], '', STOP_TIMEOUT).then((r) => (r && !r.code ? r.stdout.trim() : ''));
  });
  pi.on('tool_call', (e, ctx) => onToolCall(root(ctx), session, e, ctx));
  pi.on('tool_result', (e, ctx) => onToolResult(root(ctx), session, e, ctx));
  pi.on('before_agent_start', async (e, ctx) => {
    const ours = own || e.messageType === 'custom';
    own = false;
    const first = await started;
    started = Promise.resolve('');
    const out = ours ? null : await runHook(root(ctx), hookInput('UserPromptSubmit', session), TOOL_TIMEOUT);
    tell(ctx, out);
    const text = [first || (await rules), context(out)].filter(Boolean).join('\n');
    return text ? { systemPrompt: `${e.systemPrompt ?? ''}\n\n${text}` } : undefined;
  });
  pi.on('agent_end', async (_e, ctx) => {
    const out = await runHook(root(ctx), hookInput('Stop', session), STOP_TIMEOUT);
    if (out?.decision !== 'block' || !out.reason) return;
    if (pi.sendMessage) return void pi.sendMessage({ customType: 'hk', content: out.reason, display: false }, { triggerTurn: true, deliverAs: 'followUp' });
    if (!pi.sendUserMessage) return;
    own = true;
    pi.sendUserMessage(out.reason, { deliverAs: 'followUp' });
  });
  pi.registerCommand?.('hk', { description: 'Run hk in this project, for example: /hk gate all', handler: (args, ctx) => onCommand(root(ctx), args, ctx) });
}
