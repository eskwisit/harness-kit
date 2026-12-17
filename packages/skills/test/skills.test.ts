import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import type { CheckInput } from '@eskwisit/core';
import { skillsCheck } from '../src/skills-check.ts';
import { skills } from '../src/commands.ts';
import { findSkills } from '../src/discover.ts';
import { migrateSkill } from '../src/migrate-skill.ts';
import { parseSkill } from '../src/parse-skill.ts';
import { plugin } from '../src/plugin.ts';
import { findHarness, runSteps } from '../src/run.ts';

const SKILL = [
  '---',
  'name: lint-fix',
  'description: Fix lint errors.',
  '---',
  '',
  '# Lint',
  '',
  '## Steps',
  '',
  '```bash',
  '# comment',
  '$ pnpm lint --fix',
  'pnpm test',
  '```',
  '',
  '## Rules',
  '',
  '- Never use `eval` in `src/**/*.ts`.',
  '- Always run the tests.',
  '- Do not skip the hooks.',
  '',
  '## Notes',
  '',
  'Lint is fast.',
  '',
  '',
  'It is cheap.',
  '',
].join('\n');

const PATH = '.claude/skills/lint-fix/SKILL.md';
const out = () => {
  const lines: string[] = [];
  return { lines, ctx: { cli: '', root: () => '', out: (l: string) => void lines.push(l), fail: (m: string) => (lines.push(m), 1) } };
};

test('parse: front matter, steps, rules, forbid, globs and kept prose', () => {
  const p = parseSkill(SKILL);
  assert.equal(p.name, 'lint-fix');
  assert.equal(p.description, 'Fix lint errors.');
  assert.deepEqual(p.steps, [{ name: 'pnpm lint', cmd: 'pnpm lint --fix' }, { name: 'pnpm test', cmd: 'pnpm test' }]);
  assert.equal(p.rules.length, 3);
  assert.deepEqual(p.forbid, [{ pattern: 'eval', message: 'Never use `eval` in `src/**/*.ts`.' }]);
  assert.deepEqual(p.globs, ['src/**/*.ts']);
  assert.ok(p.kept.includes('Lint is fast.'));
  assert.ok(!p.kept.some((l) => l.includes('Never')));
});

test('parse: escapes the forbidden pattern and removes duplicates', () => {
  const p = parseSkill('- Do not call `a.b()`.\n- Do not call `a.b()`.\n');
  assert.deepEqual(p.forbid.map((f) => f.pattern), ['a\\.b\\(\\)']);
  assert.equal(p.rules.length, 1);
});

test('findSkills lists the SKILL.md files, sorted', () => {
  const r = repo({ 'skills/b/SKILL.md': 'x', '.claude/skills/a/SKILL.md': 'x', '.pi/skills/c/README.md': 'x' });
  assert.deepEqual(findSkills(r.root), ['.claude/skills/a/SKILL.md', 'skills/b/SKILL.md']);
});

test('migrate trims SKILL.md, writes harness.json and is idempotent', () => {
  const r = repo({ [PATH]: SKILL });
  const dry = migrateSkill(r.root, PATH, { dryRun: true });
  assert.equal(readFileSync(join(r.root, PATH), 'utf8'), SKILL);
  assert.deepEqual([dry.rules, dry.steps, dry.forbid], [3, 2, 1]);
  migrateSkill(r.root, PATH);
  const md = readFileSync(join(r.root, PATH), 'utf8');
  const json = readFileSync(join(r.root, '.claude/skills/lint-fix/harness.json'), 'utf8');
  assert.ok(json.endsWith('}\n'));
  assert.ok(md.includes('Harness: harness.json. Run `hk skills run lint-fix`.'));
  assert.ok(!md.includes('## Steps') && !md.includes('## Rules') && !md.includes('pnpm'));
  assert.ok(md.includes('## Notes\n\nLint is fast.\n\nIt is cheap.'));
  assert.equal(migrateSkill(r.root, PATH).changed, false);
  assert.equal(readFileSync(join(r.root, PATH), 'utf8'), md);
  assert.equal(readFileSync(join(r.root, '.claude/skills/lint-fix/harness.json'), 'utf8'), json);
});

test('run executes steps in order and stops at the first failure', () => {
  const lines: string[] = [];
  const base = { name: 'x', description: '', globs: [], rules: [], forbid: [] };
  const r = repo();
  const steps = [{ name: 'true', cmd: 'true' }, { name: 'false', cmd: 'false' }, { name: 'echo', cmd: 'echo no' }];
  assert.equal(runSteps(r.root, { ...base, steps }, { out: (l) => lines.push(l) }), 1);
  assert.deepEqual(lines, ['step 1/3: true', 'step 2/3: false']);
  assert.equal(runSteps(r.root, { ...base, steps: [steps[0]!] }, { out: () => undefined }), 0);
  assert.equal(runSteps(r.root, { ...base, steps }, { dryRun: true, out: (l) => lines.push(l) }), 0);
  assert.ok(lines.includes('echo no'));
});

test('the command lists, runs a skill by name and fails on an unknown subcommand', () => {
  const r = repo({ [PATH]: SKILL, 'skills/plain/SKILL.md': '---\nname: plain\ndescription: Plain.\n---\n\n# plain\n' });
  migrateSkill(r.root, PATH);
  const o = out();
  o.ctx.root = () => r.root;
  assert.equal(skills(['ls'], o.ctx), 0);
  assert.deepEqual(o.lines, [`${PATH}: lint-fix (3 rules, 2 steps, 1 forbid)`, 'skills/plain/SKILL.md: plain (markdown only)']);
  assert.equal(findHarness(r.root, 'lint-fix')?.steps.length, 2);
  assert.equal(skills(['run', 'lint-fix', '--dry-run'], o.ctx), 0);
  assert.equal(skills(['check'], o.ctx), 0);
  assert.equal(skills(['nope'], o.ctx), 1);
  assert.equal(skills.help?.startsWith('hk skills'), true);
});

test('context gives the rules of the skills whose globs match', () => {
  const r = repo({ [PATH]: SKILL });
  migrateSkill(r.root, PATH);
  assert.deepEqual(plugin.context?.(r.root, ['src/a/b.ts']).slice(0, 1), ['- skill lint-fix: Never use `eval` in `src/**/*.ts`.']);
  assert.deepEqual(plugin.context?.(r.root, ['docs/a.md']), []);
});

const input = (r: ReturnType<typeof repo>, paths: string[]): CheckInput => ({
  profile: r.profile(),
  snap: { base: 'HEAD', tree: '', changes: paths.map((path) => ({ path, status: 'M' as const })), added: {} } as unknown as CheckInput['snap'],
  read: (p) => readFileSync(join(r.root, p), 'utf8'),
  list: () => [],
});

test('check: a forbidden pattern gives a finding with its line', () => {
  const r = repo({ [PATH]: SKILL, 'src/a.ts': 'const a = 1;\neval(a);\n' });
  migrateSkill(r.root, PATH);
  const found = skillsCheck(input(r, ['src/a.ts']));
  assert.deepEqual(found.map((f) => [f.file, f.line]), [['src/a.ts', 2]]);
  assert.match(found[0]!.message, /Never use `eval`/);
});

test('check: an unmigrated SKILL.md and a broken harness.json give findings', () => {
  const r = repo({ [PATH]: SKILL });
  assert.match(skillsCheck(input(r, [PATH]))[0]?.message ?? '', /run hk skills migrate/);
  migrateSkill(r.root, PATH);
  assert.deepEqual(skillsCheck(input(r, [PATH])), []);
  r.write({ '.claude/skills/lint-fix/harness.json': '{"name": 1}' });
  assert.match(skillsCheck(input(r, ['.claude/skills/lint-fix/harness.json']))[0]?.message ?? '', /name and description/);
  r.write({ '.claude/skills/lint-fix/harness.json': '{nope' });
  assert.match(skillsCheck(input(r, [PATH]))[0]?.message ?? '', /not valid JSON/);
});

const LINT = [
  '---',
  'name: lint',
  'description: Use when you change TypeScript in `libs/ui/**/*.ts`.',
  '---',
  '# Lint',
  '',
  'Some context about the UI lib.',
  '',
  '## Rules',
  '- Never use `console.log` in UI code.',
  '- Always run the linter before commit.',
  '',
  '## Steps',
  '```sh',
  '$ echo linting',
  'echo done',
  '```',
  '',
].join('\n');
const LINT_PATH = '.claude/skills/lint/SKILL.md';

test('migrate: globs in backticks of the description are extracted', () => {
  const r = repo({ [LINT_PATH]: LINT });
  assert.equal(migrateSkill(r.root, LINT_PATH).globs, 1);
  assert.deepEqual(parseSkill(LINT, 'lint').globs, ['libs/ui/**/*.ts']);
});

test('migrate: the harness line has the real name', () => {
  const r = repo({ [LINT_PATH]: LINT });
  migrateSkill(r.root, LINT_PATH);
  const md = readFileSync(join(r.root, LINT_PATH), 'utf8');
  assert.match(md, /Run `hk skills run lint`/);
  assert.doesNotMatch(md, /<name>/);
});

test('migrate: an existing H1 stays, none is added, and a second run is identical', () => {
  const r = repo({ [LINT_PATH]: LINT });
  migrateSkill(r.root, LINT_PATH);
  const md = readFileSync(join(r.root, LINT_PATH), 'utf8');
  assert.deepEqual(md.split('\n').filter((l) => /^# /.test(l)), ['# Lint']);
  assert.equal(migrateSkill(r.root, LINT_PATH).changed, false);
  assert.equal(readFileSync(join(r.root, LINT_PATH), 'utf8'), md);
  assert.deepEqual(parseSkill(md, 'lint').kept.filter((l) => l.includes('Harness:')), []);
});
