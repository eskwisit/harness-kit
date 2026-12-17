import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { repo } from '@eskwisit/core/testing';
import { migrateSkill } from '../src/migrate-skill.ts';
import { skillProblems } from '../src/skill-problems.ts';
import { specProblems } from '../src/spec-problems.ts';

const FILE = 'skills/my-skill/SKILL.md';
const doc = (...fm: string[]) => ['---', ...fm, '---', '', '# Body', ''].join('\n');
const MIN = doc('name: my-skill', 'description: Does a thing.');
const has = (problems: string[], re: RegExp) => assert.ok(problems.some((p) => re.test(p) && p.includes(FILE)), problems.join('\n'));

test('a minimal skill is valid', () => assert.deepEqual(specProblems(FILE, MIN), []));

test('a skill with all fields and a metadata map is valid', () => {
  const text = doc('name: my-skill', 'description: >', '  Does a thing', '  well.', 'license: MIT', 'compatibility: Needs git.', 'allowed-tools: Bash(git:*) Read', 'metadata:', '  author: me', '  version: "1.0"');
  assert.deepEqual(specProblems(FILE, text), []);
});

test('front matter is required and must close', () => {
  has(specProblems(FILE, '# No front matter\n'), /must start with a ---/);
  has(specProblems(FILE, '---\nname: my-skill\n'), /no closing ---/);
});

test('front matter must be a mapping', () => has(specProblems(FILE, '---\n- a\n- b\n---\n'), /key: value/));

test('unknown fields move under metadata', () => {
  const problems = specProblems(FILE, doc('name: my-skill', 'description: D.', 'harness: x', 'version: 1'));
  has(problems, /unknown field harness; move it under metadata/);
  has(problems, /unknown field version; move it under metadata/);
});

test('name rules', () => {
  const check = (name: string) => specProblems(FILE, doc(`name: ${name}`, 'description: D.'));
  has(specProblems(FILE, doc('description: D.')), /name is required/);
  has(check('a'.repeat(65)), /65 chars/);
  has(check('My_Skill'), /outside a-z/);
  has(check('-my-skill'), /hyphen/);
  has(check('my-skill-'), /hyphen/);
  has(check('my--skill'), /two hyphens/);
  has(check('other'), /differs from the folder "my-skill"/);
});

test('description rules', () => {
  has(specProblems(FILE, doc('name: my-skill')), /description is required/);
  has(specProblems(FILE, doc('name: my-skill', 'description:')), /description is required/);
  has(specProblems(FILE, doc('name: my-skill', `description: ${'d'.repeat(1025)}`)), /1025 chars/);
});

test('compatibility has a limit of 500 chars', () => {
  has(specProblems(FILE, doc('name: my-skill', 'description: D.', `compatibility: ${'c'.repeat(501)}`)), /compatibility has 501/);
});

test('a long body gives no problem: the llm limit of the hk gate covers the length', () => {
  assert.deepEqual(specProblems(FILE, `${MIN}${'line\n'.repeat(600)}`), []);
});

test('migrate output passes specProblems, with unknown keys under metadata', () => {
  const path = '.claude/skills/lint-fix/SKILL.md';
  const text = ['---', 'name: lint-fix', 'description: Fix lint.', 'tags: a b', 'metadata:', '  x: y', '---', '', '- Always run tests.', ''].join('\n');
  const r = repo({ [path]: text });
  migrateSkill(r.root, path);
  const out = readFileSync(`${r.root}/${path}`, 'utf8');
  assert.deepEqual(specProblems(path, out), []);
  assert.match(out, /metadata:\n {2}x: y\n {2}tags: "a b"/);
});

test('migrate adds missing front matter', () => {
  const path = 'skills/plain/SKILL.md';
  const r = repo({ [path]: '# Plain\n\nDoes it.\n' });
  migrateSkill(r.root, path);
  assert.deepEqual(specProblems(path, readFileSync(`${r.root}/${path}`, 'utf8')), []);
});

test('a skill that hk generated needs no migration', () => {
  const path = '.agents/skills/hk-x/SKILL.md';
  const r = repo({ [path]: doc('name: hk-x', 'description: Upstream advice.', 'metadata:', '  generator: hk') + 'Use the upstream style guide.\n' });
  assert.deepEqual(skillProblems(r.root, path), []);
});
