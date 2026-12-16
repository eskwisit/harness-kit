import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { spawn, spawnSync } from 'node:child_process';
import { AGENTS } from '../src/agent-registry.ts';
import { hookScript, hookShell } from '../src/hook-shell.ts';

type Start = { input: Record<string, unknown>; later: Record<string, unknown>; warns: (out: unknown, text: string) => boolean };

const claudeStart = (event: string, input: Record<string, unknown>) => ({ ...input, hook_event_name: event });

const STARTS: Record<string, Start> = {
  claude: {
    input: claudeStart('SessionStart', { session_id: 's-1' }),
    later: claudeStart('PreToolUse', { session_id: 's-2' }),
    warns: (out, text) => (out as { hookSpecificOutput: { additionalContext: string }; systemMessage: string }).hookSpecificOutput.additionalContext.includes(text),
  },
  codex: {
    input: claudeStart('UserPromptSubmit', { session_id: 'c-1' }),
    later: claudeStart('PostToolUse', { session_id: 'c-2' }),
    warns: (out, text) => (out as { systemMessage: string }).systemMessage.includes(text),
  },
  cursor: {
    input: { hook_event_name: 'sessionStart', conversation_id: 'u-1' },
    later: { hook_event_name: 'preToolUse', conversation_id: 'u-2' },
    warns: (out, text) => (out as { additional_context: string }).additional_context.includes(text),
  },
  antigravity: {
    input: { hookEventName: 'PreInvocation', conversationId: 'a-1' },
    later: { hookEventName: 'PostToolUse', conversationId: 'a-2' },
    warns: (out, text) => JSON.stringify(out).includes(text) && Array.isArray((out as { injectSteps: unknown[] }).injectSteps),
  },
};

function project(hk?: string): { dir: string; tmp: string } {
  const dir = mkdtempSync(join(tmpdir(), 'hk-shell-'));
  const tmp = mkdtempSync(join(tmpdir(), 'hk-shell-tmp-'));
  if (hk !== undefined) {
    mkdirSync(join(dir, 'node_modules/.bin'), { recursive: true });
    writeFileSync(join(dir, 'node_modules/.bin/hk'), hk);
    chmodSync(join(dir, 'node_modules/.bin/hk'), 0o755);
  }
  return { dir, tmp };
}

function run(script: string, p: { dir: string; tmp: string }, input: object, env: Record<string, string> = {}) {
  const r = spawnSync('sh', ['-c', script], { cwd: p.dir, input: JSON.stringify(input), encoding: 'utf8', env: { PATH: process.env['PATH'] ?? '', TMPDIR: p.tmp, ...env } });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

const hosts = AGENTS.flatMap((a) => (a.hookAdapter ? [a.hookAdapter] : []));

test('every agent that runs the hk hook has a warning format here', () => {
  assert.deepEqual(hosts.sort(), Object.keys(STARTS).sort());
});

for (const agent of hosts) {
  const start = STARTS[agent]!;
  const script = hookShell(agent);

  test(`the hook of ${agent} exits 0 and warns once for a session when hk is not installed`, () => {
    const p = project();
    const first = run(script, p, start.input);
    assert.equal(first.status, 0);
    const out: unknown = JSON.parse(first.stdout);
    assert.ok(start.warns(out, 'hk is not installed in this repo'), first.stdout);
    assert.ok(start.warns(out, 'Run: npm install'), first.stdout);
    const again = run(script, p, start.input);
    assert.equal(again.status, 0);
    assert.equal(again.stdout, '');
  });

  test(`the hook of ${agent} stays silent for an event that cannot carry a message`, () => {
    const r = run(script, project(), start.later);
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
  });

  test(`the hook of ${agent} exits 0 with a warning when hk crashes without output`, () => {
    const p = project('#!/bin/sh\necho "Error [ERR_MODULE_NOT_FOUND]: missing" >&2\nexit 1\n');
    writeFileSync(join(p.dir, 'pnpm-lock.yaml'), '');
    const r = run(script, p, start.input);
    assert.equal(r.status, 0);
    assert.match(r.stderr, /ERR_MODULE_NOT_FOUND/);
    const out: unknown = JSON.parse(r.stdout);
    assert.ok(start.warns(out, 'hk crashed with exit code 1: Error [ERR_MODULE_NOT_FOUND]: missing'), r.stdout);
    assert.ok(start.warns(out, 'Run: pnpm install'), r.stdout);
  });

  test(`the hook of ${agent} passes the output and the stdin of hk on`, () => {
    const p = project('#!/bin/sh\ncat >/dev/null\necho \'{"ok":true}\'\n');
    const r = run(script, p, start.input);
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '{"ok":true}\n');
  });

  test(`the hook of ${agent} stays silent when hk exits 0 without output`, () => {
    const r = run(script, project('#!/bin/sh\nexit 0\n'), start.input);
    assert.deepEqual([r.status, r.stdout], [0, '']);
  });
}

test('the plugin script run.sh is the generated script for Claude Code', () => {
  const file = readFileSync(new URL('../../gate/hooks/run.sh', import.meta.url), 'utf8');
  assert.equal(file, `#!/bin/sh\n${hookScript('claude', 'cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0', '').join('\n')}\n`);
});

test('the plugin script run.sh warns when hk is missing', () => {
  const p = project();
  const r = spawnSync('sh', [new URL('../../gate/hooks/run.sh', import.meta.url).pathname], { input: JSON.stringify(STARTS['claude']!.input), encoding: 'utf8', env: { PATH: process.env['PATH'] ?? '', TMPDIR: p.tmp, CLAUDE_PROJECT_DIR: p.dir } });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /hk is not installed/);
});

test('the hook script stops hk when the host stops the wrapper', async () => {
  const p = project('#!/bin/sh\necho $$ > "$(dirname "$0")/pid"\nexec sleep 30\n');
  const pidFile = join(p.dir, 'node_modules/.bin/pid');
  const child = spawn('sh', ['-c', hookShell('claude')], { cwd: p.dir, env: { PATH: process.env['PATH'] ?? '', TMPDIR: p.tmp }, stdio: ['pipe', 'ignore', 'ignore'] });
  child.stdin.end(JSON.stringify(STARTS['claude']!.input));
  for (let i = 0; i < 100 && !existsSync(pidFile); i++) await new Promise((wait) => setTimeout(wait, 50));
  const pid = Number(readFileSync(pidFile, 'utf8'));
  const closed = new Promise((done) => child.on('close', done));
  child.kill('SIGTERM');
  await closed;
  await new Promise((wait) => setTimeout(wait, 200));
  assert.throws(() => process.kill(pid, 0));
});
