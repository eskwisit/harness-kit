import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { guardShell } from '../src/guard-shell.ts';

function setup(name = 'main') {
  const main = join(realpathSync(mkdtempSync(join(tmpdir(), 'hk-shell-'))), name);
  const dir = join(main, '.hk-sessions', 's1');
  mkdirSync(join(main, 'pkg', 'only-main'), { recursive: true });
  mkdirSync(join(dir, 'pkg'), { recursive: true });
  writeFileSync(join(main, 'who.txt'), 'main\n');
  writeFileSync(join(dir, 'who.txt'), 'session\n');
  const guard = (command: string, cwd: string | undefined = main) => guardShell(main, dir, { tool: 'Bash', paths: [], command, ...(cwd ? { cwd } : {}) });
  const fixed = (command: string, cwd = main): string => {
    const verdict = guard(command, cwd);
    if (!verdict || typeof verdict === 'string' || !verdict.command) assert.fail(`no correction of ${command}`);
    return verdict.command;
  };
  const run = (command: string, cwd = main) => execFileSync('/bin/bash', ['-c', fixed(command, cwd)], { cwd, encoding: 'utf8' });
  return { main, dir, guard, fixed, run };
}

test('a simple command gets the cd in front', () => {
  const { dir, fixed, run } = setup();
  assert.equal(fixed('pnpm test'), `cd ${dir} && pnpm test`);
  assert.equal(fixed('cat a 2>&1 | head && ls'), `cd ${dir} && cat a 2>&1 | head && ls`);
  assert.equal(run('cat who.txt'), 'session\n');
});

test('each form of a command keeps its meaning and runs in the session checkout', () => {
  const { dir, run } = setup();
  const forms: [string, string][] = [
    ['false || cat who.txt', 'session\n'],
    ['false; cat who.txt', 'session\n'],
    ['false && echo no; pwd', `${dir}\n`],
    ['echo one\ncat who.txt', 'one\nsession\n'],
    ['cat <<EOF\n$(cat who.txt) a; b && c\nEOF', 'session a; b && c\n'],
    ["cat <<'EOF'\n$HOME || x\nEOF\n", '$HOME || x\n'],
    ['cat who.txt & wait', 'session\n'],
    ['cat who.txt &', 'session\n'],
    ['(cat who.txt; pwd)', `session\n${dir}\n`],
    ['if test -f who.txt; then cat who.txt; fi', 'session\n'],
    ['echo a \\\n  b', 'a b\n'],
    ['cd pkg && pwd', `${dir}/pkg\n`],
    ['# note\ncat who.txt', 'session\n'],
  ];
  for (const [command, out] of forms) assert.equal(run(command), out, command);
});

test('a path with a space, a quote, a dollar sign and a backquote is safe', () => {
  const { run } = setup("my repo's $(touch hacked) `id`");
  assert.equal(run('cat who.txt'), 'session\n');
  assert.equal(run('false; cat who.txt'), 'session\n');
});

test('a command in a subfolder of the main checkout goes to the same subfolder, or is denied when it is missing', () => {
  const { main, dir, guard, run } = setup();
  assert.equal(run('pwd', join(main, 'pkg')), `${dir}/pkg\n`);
  assert.equal(typeof guard('pwd', join(main, 'pkg', 'only-main')), 'string');
});

test('a command that names the main checkout or moves to a different folder is denied', () => {
  const { main, guard } = setup();
  const commands = [`cat ${main}/who.txt`, `ls ${main}`, 'cd /tmp && ls', 'cd', 'cd ..', 'cat ../x', 'cd "$DIR" && ls', 'pushd /tmp; ls', 'ls .hk-sessions/s2', 'cd - && ls'];
  for (const command of commands) assert.match(String(guard(command)), /^Your checkout is .* && <command>$/, command);
});

test('a command that names the main checkout through the home folder is denied', () => {
  const main = join(homedir(), 'hk-no-such-repo');
  const dir = join(realpathSync(mkdtempSync(join(tmpdir(), 'hk-shell-'))), 's1');
  const short = relative(homedir(), main);
  for (const command of [`cat ~/${short}/a`, `cat $HOME/${short}/a`, `cat "\${HOME}/${short}/a"`]) {
    assert.equal(typeof guardShell(main, dir, { tool: 'Bash', paths: [], command, cwd: main }), 'string', command);
  }
});

test('a command that is in the session checkout, outside the repo or empty runs unchanged', () => {
  const { dir, guard } = setup();
  assert.equal(guard('ls', dir), null);
  assert.equal(guard(`cd ${dir} && ls`), null);
  assert.equal(guard('ls', tmpdir()), null);
  assert.equal(guard('  '), null);
});

test('without a folder, only a command that names the main checkout is denied', () => {
  const { main, dir } = setup();
  assert.equal(guardShell(main, dir, { tool: 'Bash', paths: [], command: 'ls' }), null);
  assert.equal(typeof guardShell(main, dir, { tool: 'Bash', paths: [], command: `cat ${main}/a` }), 'string');
});
