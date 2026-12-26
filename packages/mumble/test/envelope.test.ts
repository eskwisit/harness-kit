import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { claudeHook, mumble } from '../src/index.ts';
import { DEFAULTS, readsOriginal, shrinkDeep, shrinkText, shrinkWithOriginal } from '../src/shrink.ts';

const ORIGINAL = /\[mumble\] original \(\d+ chars\): (.+)$/gm;
const log = Array.from({ length: 300 }, (_, i) => (i === 150 ? 'TypeError: boom "quoted"' : `line ${i} ${'x'.repeat(90)}`)).join('\n');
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
  const marks = lines.filter((l) => /^\[mumble\] lines \d+-\d+ elided$/.test(l));
  assert.equal(marks.length, 2);
  const kept = new Set(lines);
  const missing = log.split('\n').flatMap((l, i) => (kept.has(l) ? [] : [i + 1]));
  const ranges = marks.map((m) => m.match(/\d+/g)!.map(Number));
  assert.deepEqual([missing[0], missing.at(-1)], [ranges[0]![0], ranges[1]![1]]);
  assert.equal(missing.length, ranges.reduce((sum, [a, b]) => sum + b! - a! + 1, 0));
});

test('pretty-printed input gives the same result as compact input', () => {
  const value = shell();
  assert.equal(shrinkText(JSON.stringify(value, null, 2)), shrinkText(JSON.stringify(value)));
});

test('each short stream has the path of its own full text', (t) => {
  const stderr = log.replaceAll('line', 'text');
  const result = JSON.parse(shrinkWithOriginal('s', JSON.stringify(shell({ stderr })), undefined, tempCwd(t))!) as ReturnType<typeof shell>;
  assert.equal(readFileSync(paths(result.stdout)[0]!, 'utf8'), log);
  assert.equal(readFileSync(paths(result.stderr)[0]!, 'utf8'), stderr);
});

test('trailing text stays exact and a second shell result shrinks too', (t) => {
  const tail = `\n\nGotcha: {a} "trap"\n${'long hint '.repeat(400)}`;
  const one = shrinkText(`${JSON.stringify(shell())}${tail}`)!;
  assert.ok(one.endsWith(tail));
  assert.ok((JSON.parse(one.slice(0, -tail.length)) as ReturnType<typeof shell>).stdout.includes('TypeError: boom'));
  const two = shrinkWithOriginal('s', `${JSON.stringify(shell())}\n${JSON.stringify(shell())}${tail}`, undefined, tempCwd(t))!;
  const values = two.slice(0, -tail.length).split('\n').map((line) => JSON.parse(line) as ReturnType<typeof shell>);
  assert.equal(values.length, 2);
  assert.equal(values.flatMap((v) => paths(v.stdout)).length, 2);
});

test('a wrapped passing test log keeps its summary, but not when the command failed', () => {
  const short = JSON.parse(shrinkText(JSON.stringify(shell({ stdout: passing })))!) as ReturnType<typeof shell>;
  assert.equal(short.stdout, '[mumble] 30 lines of passing tests elided\nℹ tests 30\nℹ pass 30\nℹ fail 0');
  assert.equal(shrinkText(JSON.stringify(shell({ stdout: passing, exitCode: 1 }))), null);
});

test('a text in the limit stays byte for byte, also with errors, colors and repeated lines', () => {
  const text = `\u001b[31mred\u001b[0m\n${'same\n'.repeat(1000)}Error: boom\n`.padEnd(DEFAULTS.limit, 'z');
  assert.equal(shrinkText(text), null);
  assert.equal(shrinkText(JSON.stringify(shell({ stdout: text }))), null);
  assert.ok(shrinkText(`${text}z`));
});

test('noise goes first, and no fact is cut when the rest is in the limit', () => {
  const facts = Array.from({ length: 100 }, (_, i) => `fact ${i}`);
  const short = shrinkText(['10%\r90%\r\u001b[32mdone\u001b[0m', ...'waiting for the lock'.concat('\n').repeat(2000).trim().split('\n'), ...facts].join('\n'))!;
  assert.equal(short, ['done', 'waiting for the lock', '[mumble] the line above occurs 1999 more times', ...facts].join('\n'));
});

test('malformed JSON and one very long line stay bounded and keep the error', () => {
  const broken = JSON.stringify(shell({ stdout: log.replace('TypeError: boom', 'failed: boom') })).slice(0, -20);
  const long = `${'a '.repeat(20000)}Error: deep${' b'.repeat(20000)}`;
  for (const [text, fact] of [[broken, 'failed: boom'], [long, 'Error: deep'], [`${long}\n${log}`, 'Error: deep']] as const) {
    const short = shrinkText(text)!;
    assert.ok(short.includes(fact));
    assert.ok(short.length < DEFAULTS.limit * 1.1);
  }
});

test('a mark counts the error lines that do not fit', () => {
  const text = Array.from({ length: 1000 }, (_, i) => `error ${i} ${'e'.repeat(60)}`).join('\n');
  const short = shrinkText(text)!;
  assert.ok(short.length < DEFAULTS.limit * 1.1);
  const marks = [...short.matchAll(/lines (\d+)-(\d+) elided, (\d+) with error words/g)];
  assert.ok(marks.length > 0);
  for (const [, from, to, count] of marks) assert.equal(Number(count), Number(to) - Number(from) + 1);
});

test('a tool call that reads a full text gets it complete', (t) => {
  const cwd = tempCwd(t);
  const short = shrinkDeep('s', shell(), undefined, cwd).value.stdout;
  const input = { command: `sed -n 1,300p ${paths(short)[0]!}` };
  const event = { hook_event_name: 'PostToolUse', session_id: 's', cwd, tool_name: 'Bash', tool_response: shell() };
  assert.equal(claudeHook({ ...event, tool_input: input }), '');
  assert.notEqual(claudeHook({ ...event, tool_input: { command: 'cat log.txt' } }), '');
  assert.equal(readsOriginal({ command: 'ls packages/mumble/src' }), false);
  assert.equal(readsOriginal(undefined), false);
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
  const withoutPath = (stream: string) => stream.replace(ORIGINAL, '');
  assert.equal(withoutPath((JSON.parse(text.split('\n')[0]!) as ReturnType<typeof shell>).stderr), withoutPath(deep.stderr));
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
