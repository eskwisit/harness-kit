import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { hookEnv } from './hook-env.ts';
import { failureWarning, missingWarning } from './install-hint.ts';
import { pickSession } from './pick-session.ts';
import { withPrompt } from './without-host-delegation.ts';

type Part = { type?: string; text?: string };
type Event = { toolName?: string; toolCallId?: string; input?: Record<string, unknown>; content?: Part[]; systemPrompt?: string; messageType?: string };
type Ui = { select?: (title: string, options: string[], opts?: Record<string, unknown>) => Promise<string | undefined>; confirm?: (title: string, message: string) => Promise<boolean>; notify?: (text: string, kind: string) => void };
type Ctx = { cwd?: string; ui?: Ui };
type Output = { decision?: string; reason?: string; systemMessage?: string; hookSpecificOutput?: { permissionDecision?: string; permissionDecisionReason?: string; additionalContext?: string; updatedInput?: Record<string, unknown> } };
type Pi = {
  on: (event: string, handler: (event: Event, ctx: Ctx) => unknown) => void;
  sendUserMessage?: (text: string, options?: { deliverAs?: string }) => unknown;
  sendMessage?: (message: { customType: string; content: string; display: boolean }, options?: { triggerTurn?: boolean; deliverAs?: string }) => unknown;
  exec?: (command: string, args: string[], options?: { cwd?: string; timeout?: number }) => Promise<{ stdout: string; stderr: string; code: number }>;
  registerCommand?: (name: string, def: { description: string; handler: (args: string, ctx: Ctx) => Promise<void> }) => void;
};

const TOOL_NAMES: Record<string, string> = { bash: 'Bash', read: 'Read', edit: 'Edit', write: 'Write', grep: 'Grep', find: 'Glob', ls: 'Glob', subagent: 'Task' };
const STOP_TIMEOUT = 28_000;
const TOOL_TIMEOUT = 10_000;

/**
 * Gives the input of `hk hook` for one tool event of the desktop app or the pi CLI.
 * @param event - The hook event name of `hk hook`.
 * @param session - The session id.
 * @param e - The tool event.
 * @param cwd - The folder where the tools of the agent run.
 * @returns The hook input.
 */
export function hookInput(event: string, session: string, e: Event = {}, cwd?: string): Record<string, unknown> {
  const name = String(e.toolName ?? '');
  const input = { ...e.input };
  const file = input['file_path'] ?? input['path'];
  if (file !== undefined) input['file_path'] = file;
  const response = e.content?.map((p) => p.text ?? '').join('\n');
  return { hook_event_name: event, session_id: session, ...(cwd ? { cwd } : {}), tool_name: TOOL_NAMES[name] ?? name, tool_input: input, ...(e.toolCallId ? { tool_use_id: e.toolCallId } : {}), ...(response ? { tool_response: response } : {}) };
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
type Warn = (text: string) => void;

async function runHk(root: string, args: string[], stdin: string, timeout: number): Promise<Run | null> {
  const bin = hkBin(root);
  if (!bin) return null;
  const env = await hookEnv();
  return new Promise((done) => {
    const child = execFile(bin, args, { cwd: root, env, timeout, maxBuffer: 1 << 20 }, (err, stdout, stderr) => {
      done({ stdout, stderr: err?.killed ? `timed out after ${timeout / 1000}s` : stderr, code: err ? Number(err.code) || 1 : 0 });
    });
    child.stdin?.on('error', () => undefined);
    child.stdin?.end(stdin);
  });
}

const firstLine = (text: string) => text.trim().split('\n')[0] ?? '';

async function runHook(root: string, input: Record<string, unknown>, timeout: number, warn: Warn): Promise<Output | null> {
  const run = await runHk(root, ['hook'], JSON.stringify(input), timeout);
  if (!run) {
    if (existsSync(join(root, 'harness.json'))) warn(missingWarning(root));
    return null;
  }
  const out = run.stdout.trim();
  if (!out) {
    if (run.code) warn(failureWarning(root, firstLine(run.stderr) || `exit code ${run.code}`));
    return null;
  }
  try {
    return JSON.parse(out) as Output;
  } catch {
    warn(failureWarning(root, `the output is not JSON: ${firstLine(out)}`));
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

const changesInPlace = (e: Event) => Boolean(e.input) && Object.hasOwn(TOOL_NAMES, e.toolName ?? '');

function change(e: Event, updated: Record<string, unknown> | undefined): undefined {
  const input = e.input;
  if (!input || !updated) return undefined;
  for (const key of ['command', 'path', 'file_path', 'pattern']) if (key in updated && (key in input || key === 'path')) input[key] = updated[key];
  return undefined;
}

async function onToolCall(root: string, session: string, e: Event, ctx: Ctx, warn: Warn) {
  const res = await runHook(root, { ...hookInput('PreToolUse', session, e, root), rewrites: changesInPlace(e) }, TOOL_TIMEOUT, warn);
  tell(ctx, res);
  const out = res?.hookSpecificOutput;
  if (!out?.permissionDecision) return change(e, out?.updatedInput);
  const reason = out.permissionDecisionReason ?? 'hk stopped this tool call.';
  if (out.permissionDecision === 'ask' && (await allowed(ctx, reason))) return change(e, out.updatedInput);
  return { block: true, reason };
}

async function onToolResult(root: string, session: string, e: Event, ctx: Ctx, warn: Warn) {
  const res = await runHook(root, hookInput('PostToolUse', session, e, root), TOOL_TIMEOUT, warn);
  tell(ctx, res);
  const text = context(res);
  return text ? { content: [...(e.content ?? []), { type: 'text', text }] } : undefined;
}

async function onCommand(root: string, args: string, ctx: Ctx) {
  const r = await runHk(root, args.trim().split(/\s+/).filter(Boolean), '', 300_000);
  if (!r) return void ctx.ui?.notify?.(missingWarning(root), 'warning');
  ctx.ui?.notify?.(`${r.stdout}${r.stderr}`.trim().slice(-1500) || `hk exited with code ${r.code}`, r.code ? 'error' : 'info');
}

function warner(): { warn: (ctx: Ctx) => Warn; reset: () => void } {
  let warned = false;
  return {
    reset: () => void (warned = false),
    warn: (ctx) => (text) => {
      if (warned) return;
      warned = true;
      if (ctx.ui?.notify) ctx.ui.notify(text, 'warning');
      else process.stderr.write(`${text}\n`);
    },
  };
}

/**
 * The agent extension of hk for the desktop app and the pi CLI: it runs `hk hook` of the repo at the start of a session, and at each tool call, tool result, request and end of turn.
 * The pi CLI runs a tool with the input that the extension changed in place. The desktop app gives the extension a copy and its tool names start with a capital letter, so hk denies there.
 * When hk is missing or fails, it never blocks a tool call: it tells the user once for each session.
 * A subagent process that pi starts directly shares the session of its parent, so its edits go to the worktree of the parent. It only runs the guard before tool calls.
 * Other processes with HK_SESSION in their environment get their own session.
 * @param pi - The pi ExtensionAPI.
 */
export default function hkExtension(pi: Pi): void {
  let current = pickSession();
  let own = false;
  const once = warner();
  let started: Promise<string> = Promise.resolve('');
  let rules: Promise<string> = Promise.resolve('');
  const root = (ctx?: Ctx) => ctx?.cwd ?? process.cwd();
  const warn = once.warn;
  pi.on('session_start', (_e, ctx) => {
    current = pickSession();
    once.reset();
    started = current.shared ? Promise.resolve('') : runHook(root(ctx), hookInput('SessionStart', current.id), STOP_TIMEOUT, warn(ctx)).then(context);
    rules = runHk(root(ctx), ['rules'], '', STOP_TIMEOUT).then((r) => (r && !r.code ? r.stdout.trim() : ''));
  });
  pi.on('tool_call', (e, ctx) => onToolCall(root(ctx), current.id, e, ctx, warn(ctx)));
  pi.on('tool_result', (e, ctx) => current.shared ? undefined : onToolResult(root(ctx), current.id, e, ctx, warn(ctx)));
  pi.on('before_agent_start', async (e, ctx) => {
    const ours = own || e.messageType === 'custom';
    own = false;
    const first = await started;
    started = Promise.resolve('');
    const out = ours || current.shared ? null : await runHook(root(ctx), hookInput('UserPromptSubmit', current.id), TOOL_TIMEOUT, warn(ctx));
    tell(ctx, out);
    const text = [first || (await rules), context(out)].filter(Boolean).join('\n');
    return withPrompt(e.systemPrompt, text, current.shared);
  });
  pi.on('agent_end', async (_e, ctx) => {
    if (current.shared) return;
    const out = await runHook(root(ctx), hookInput('Stop', current.id), STOP_TIMEOUT, warn(ctx));
    if (out?.decision !== 'block' || !out.reason) return;
    if (pi.sendMessage) return void pi.sendMessage({ customType: 'hk', content: out.reason, display: false }, { triggerTurn: true, deliverAs: 'followUp' });
    if (!pi.sendUserMessage) return;
    own = true;
    pi.sendUserMessage(out.reason, { deliverAs: 'followUp' });
  });
  pi.on('session_shutdown', async (_e, ctx) => {
    if (!current.shared) await runHook(root(ctx), hookInput('SessionEnd', current.id), STOP_TIMEOUT, warn(ctx));
  });
  pi.registerCommand?.('hk', { description: 'Run hk in this project, for example: /hk gate all', handler: (args, ctx) => onCommand(root(ctx), args, ctx) });
}
