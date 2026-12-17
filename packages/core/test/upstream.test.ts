import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { BUILTIN_PLUGINS } from '../src/builtin-plugins.ts';
import { sync } from '../src/sync.ts';
import { repo } from '../src/testing/repo.ts';
import { upstreamSkill } from '../src/upstream-skill.ts';

const full = { title: 'Lib', when: 'Upstream best practices for Lib. Use this skill before you write Lib code.', llms: 'https://x.dev/llms.txt', docs: ['https://x.dev/a'], mcp: { server: 'srv', tool: 'tool_a' }, context7: '/x/lib' };

test('upstreamSkill gives a valid frontmatter and ordered steps', () => {
  const text = upstreamSkill('lib', full);
  const [, head, body] = text.split('---\n');
  assert.deepEqual(head?.split('\n').filter((l) => /^\w/.test(l)).map((l) => l.split(':')[0]), ['name', 'description', 'metadata']);
  assert.match(text, /^---\nname: hk-lib\ndescription: .+\nmetadata:\n {2}generator: hk\n---\n/);
  assert.ok(body && body.split('\n').length <= 40);
  const at = ['call tool_a of MCP server srv', 'fetch https://x.dev/llms.txt', 'query context7 library /x/lib', 'read https://x.dev/a'].map((s) => text.indexOf(s));
  assert.ok(at.every((n, i) => n > 0 && (i === 0 || n > at[i - 1]!)));
  assert.ok(text.trimEnd().endsWith('The repo rules from `hk context` win over upstream advice.'));
});

test('upstreamSkill omits missing sources and cuts a long description', () => {
  const text = upstreamSkill('lib', { title: 'Lib', when: 'x'.repeat(2000) });
  assert.doesNotMatch(text, /MCP|fetch|context7/);
  assert.ok(text.split('\n')[2]!.length <= 'description: '.length + 1024);
});

test('each plugin upstream gives a valid skill name and description', () => {
  for (const p of Object.values(BUILTIN_PLUGINS).filter((x) => x.upstream)) {
    const name = `hk-${p.id}`;
    assert.match(name, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(name.length <= 64 && p.upstream!.when.length <= 1024);
  }
});

test('sync writes the skills of detected plugins, then removes only the stale ones of hk', () => {
  const r = repo({ 'package.json': '{"name":"d","dependencies":{"tailwindcss":"4.0.0"}}\n' });
  const profile = r.profile();
  assert.ok(sync(profile, false).includes('.agents/skills/hk-tailwind/SKILL.md'));
  for (const dir of ['.agents/skills', '.claude/skills']) assert.match(readFileSync(join(r.root, dir, 'hk-tailwind/SKILL.md'), 'utf8'), /name: hk-tailwind/);
  assert.deepEqual(sync(profile, true), []);
  r.write({ '.agents/skills/hk-mine/SKILL.md': '---\nname: hk-mine\n---\n', '.claude/skills/hk-old/SKILL.md': upstreamSkill('old', full) });
  const stale = sync(profile, true);
  assert.deepEqual(stale, ['.claude/skills/hk-old/SKILL.md']);
  sync(profile, false);
  assert.equal(existsSync(join(r.root, '.claude/skills/hk-old/SKILL.md')), false);
  assert.equal(existsSync(join(r.root, '.agents/skills/hk-mine/SKILL.md')), true);
  assert.equal(existsSync(join(r.root, '.agents/skills/hk-tailwind/SKILL.md')), true);
});
