import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { claudeHook, mumble } from '../src/index.ts';
import { shrinkDeep, shrinkText, shrinkWithOriginal } from '../src/shrink.ts';

const ORIGINAL = /\[mumble\] original \(\d+ chars\): (.+)$/gm;
const log = Array.from({ length: 300 }, (_, i) => (i === 150 ? 'TypeError: boom "quoted"' : `line ${i} ${'x'.repeat(20)}`)).join('\n');
const passing = [...Array.from({ length: 30 }, (_, i) => `✔ case ${i} returns the sum (1.2ms)`), 'ℹ tests 30', 'ℹ pass 30', 'ℹ fail 0'].join('\n');
const shell = (extra: Record<string, unknown> = {}) => ({ commandShellId: 'bash', exitCode: 0, stderr: '', stdout: log, truncated: false, ...extra });

function tempCwd(t: TestContext): string {
  const cwd = mkdtempSync(join(tmpdir(), 'mumble-envelope-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  return cwd;
}

const paths = (text: string) => [...text.matchAll(ORIGINAL)].map((m) => m[1]!);

test('a wrapped stdout shrinks by line, keeps its error and its other fields', (t) => {
  const result = JSON.parse(shrinkWithOriginal('s', JSON.stringify(shell({ exitCode: 2 })), undefined, tempCwd(t))!) as ReturnType<typeof shell>;
  assert.deepEqual({ ...result, stdout: '' }, shell({ exitCode: 2, stdout: '' }));
  const lines = result.stdout.split('\n');
  assert.ok(lines.includes('TypeError: boom "quoted"'));
  assert.ok(lines.includes('[mumble] 110 lines elided'));
  assert.ok(lines.includes('[mumble] 109 lines elided'));
});

test('pretty-printed input gives the same result as compact input', () => {
  const value = shell();
  assert.equal(shrinkText(JSON.stringify(value, null, 2)), shrinkText(JSON.stringify(value)));
});

test('the original is complete, has real line breaks and has one path for two streams', (t) => {
  const stderr = log.replaceAll('line', 'warned');
  const result = JSON.parse(shrinkWithOriginal('s', `${JSON.stringify(shell({ stderr }))}\nGotcha: a trap`, undefined, tempCwd(t))!.replace(/\nGotcha: a trap$/, '')) as ReturnType<typeof shell>;
  assert.ok(result.stderr.length < stderr.length);
  const found = [...paths(result.stdout), ...paths(result.stderr)];
  assert.equal(found.length, 1);
  assert.equal(
    readFileSync(found[0]!, 'utf8'),
    `{"commandShellId":"bash","exitCode":0,"truncated":false}\n--- stdout ---\n${log}\n--- stderr ---\n${stderr}\n--- text after the result ---\nGotcha: a trap`,
  );
});

test('trailing text stays exact and a second shell result shrinks too', (t) => {
  const tail = `\n\nGotcha: {a} "trap"\n${'long hint '.repeat(400)}`;
  const one = shrinkText(`${JSON.stringify(shell())}${tail}`)!;
  assert.ok(one.endsWith(tail));
  assert.ok((JSON.parse(one.slice(0, -tail.length)) as ReturnType<typeof shell>).stdout.includes('TypeError: boom'));
  const two = shrinkWithOriginal('s', `${JSON.stringify(shell())}\n${JSON.stringify(shell())}${tail}`, undefined, tempCwd(t))!;
  const values = two.slice(0, -tail.length).split('\n').map((line) => JSON.parse(line) as ReturnType<typeof shell>);
  assert.equal(values.length, 2);
  assert.equal(values.flatMap((v) => paths(v.stdout)).length, 1);
});

test('a wrapped passing test log keeps its summary, but not when the command failed', () => {
  const short = JSON.parse(shrinkText(JSON.stringify(shell({ stdout: passing })))!) as ReturnType<typeof shell>;
  assert.equal(short.stdout, 'ℹ tests 30\nℹ pass 30\nℹ fail 0\n[mumble] 30 lines of passing tests elided');
  assert.equal(shrinkText(JSON.stringify(shell({ stdout: passing, exitCode: 1 }))), null);
});

test('plain text and other JSON keep the plain path', () => {
  const lines = log.split('\n');
  const expected = [...lines.slice(0, 40), '[mumble] 110 lines elided', lines[150], '[mumble] 109 lines elided', ...lines.slice(-40)].join('\n');
  assert.equal(shrinkText(log), expected);
  assert.equal(shrinkText('z'.repeat(5000)), `${'z'.repeat(600)}\n[mumble] 3800 characters elided\n${'z'.repeat(600)}`);
  assert.match(shrinkText(JSON.stringify({ data: 'z'.repeat(5000) }))!, /characters elided/);
});

test('malformed JSON falls back to a cut by character and keeps the error', () => {
  const broken = JSON.stringify(shell({ stdout: log.replace('TypeError: boom', 'failed: boom') })).slice(0, -20);
  const short = shrinkText(broken)!;
  assert.match(short, /characters elided/);
  assert.match(short, /failed: boom/);
  assert.ok(short.length < 2400);
});

test('one very long line stays bounded and keeps its error', () => {
  const long = `${'a '.repeat(20000)}Error: deep${' b'.repeat(20000)}`;
  for (const stdout of [long, `${long}\n${log}`]) {
    const short = JSON.parse(shrinkText(JSON.stringify(shell({ stdout })))!) as ReturnType<typeof shell>;
    assert.ok(short.stdout.includes('Error: deep'));
    assert.ok(short.stdout.length < 6000);
  }
});

test('many important segments stay in the size limit', () => {
  const short = shrinkText('error '.repeat(20000))!;
  assert.ok(short.length < 2400);
  assert.ok(shrinkText(Array.from({ length: 60 }, () => `error ${'e'.repeat(60)}`).join('\n'))!.length < 2400);
});

test('the Claude hook, shrinkDeep and the pi extension give the same result', (t) => {
  const cwd = tempCwd(t);
  const value = shell({ stderr: log });
  const deep = shrinkDeep('s', value, undefined, cwd).value;
  assert.deepEqual(JSON.parse(shrinkWithOriginal('s', JSON.stringify(value), undefined, cwd)!), deep);
  const hook = JSON.parse(claudeHook({ hook_event_name: 'PostToolUse', session_id: 's', cwd, tool_name: 'Bash', tool_response: value })) as { hookSpecificOutput: { updatedToolOutput: unknown } };
  assert.deepEqual(hook.hookSpecificOutput.updatedToolOutput, deep);
  const handlers = new Map<string, (event: object, ctx?: object) => unknown>();
  mumble({ on: (event, handler) => void handlers.set(event, handler as (event: object, ctx?: object) => unknown) });
  const content = [{ type: 'text', text: JSON.stringify(value) }, { type: 'text', text: 'Gotcha: a trap' }];
  const result = handlers.get('tool_result')!({ toolName: 'Bash', content }, { cwd }) as { content: { text: string }[] };
  const text = result.content[0]!.text;
  assert.ok(text.endsWith('\nGotcha: a trap'));
  assert.equal((JSON.parse(text.split('\n')[0]!) as ReturnType<typeof shell>).stderr, deep.stderr);
});

test('a short result does not shrink again', (t) => {
  const cwd = tempCwd(t);
  const many = Array.from({ length: 400 }, (_, i) => `error ${i} ${'x'.repeat(30)}`).join('\n');
  const text = shrinkWithOriginal('s', many, undefined, cwd)!;
  assert.equal(shrinkWithOriginal('s', text, undefined, cwd), null);
  const deep = shrinkDeep('s', shell({ stdout: many, stderr: many }), undefined, cwd);
  assert.equal(shrinkDeep('s', deep.value, undefined, cwd).changed, false);
  assert.equal(shrinkWithOriginal('s', JSON.stringify(deep.value), undefined, cwd), null);
});
