import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkProse, defaultLexicon, SOFTWARE_TERMS } from '@eskwisit/ste';
import { approvalPrompt, editPrompt } from '../src/approval-prompt.ts';
import { shellDecision } from '../src/shell-rules.ts';
import { preTool } from '../src/claude-hook.ts';
import { repo } from '@eskwisit/core/testing';

const CODE = /`|\bhk\b|\$|--|&&|\|/;
const opts = { lexicon: defaultLexicon(), terms: new Set(SOFTWARE_TERMS) };

const prompts = [
  editPrompt(['harness.json']),
  editPrompt(['harness.json', 'AGENTS.md']),
  approvalPrompt('cd x && pnpm hk approve "harness.json" AGENTS.md'),
  approvalPrompt('hk approve --command "git push"'),
  approvalPrompt('hk approve'),
];

test('each approval question is short ASD-STE100 text with no code and no command', () => {
  for (const p of prompts) {
    assert.doesNotMatch(p, CODE, p);
    assert.ok(p.split(/\s+/).length <= 25, p);
    assert.deepEqual(checkProse(`# Q\n\n${p.replace(/\S+\.(json|md)\b/g, 'file').replace(/the (TypeScript|ESLint|Stylelint) config|the package manifest|the agent rules|the CI workflow/g, 'the file')}\n`, opts), [], p);
  }
});

test('the approval question names the files of the command', () => {
  assert.equal(prompts[2], 'The agent wants to change harness.json and the agent rules. Do you agree?');
  assert.equal(prompts[0], 'The agent wants to change harness.json. Do you agree?');
});

test('the approval question uses a human name for known files', () => {
  assert.equal(editPrompt(['packages/a/tsconfig.json']), 'The agent wants to change the TypeScript config. Do you agree?');
  assert.equal(editPrompt(['eslint.config.js', 'package.json']), 'The agent wants to change the ESLint config and the package manifest. Do you agree?');
  assert.equal(editPrompt(['.github/workflows/ci.yml']), 'The agent wants to change the CI workflow. Do you agree?');
  assert.equal(editPrompt(['stylelint.config.mjs']), 'The agent wants to change the Stylelint config. Do you agree?');
});

test('the approval question ignores redirect tokens', () => {
  assert.equal(approvalPrompt('pnpm hk approve harness.json 2>&1'), prompts[0]);
  assert.equal(approvalPrompt('hk approve harness.json >out.txt'), prompts[0]);
  assert.equal(approvalPrompt('hk approve 2>&1'), prompts[4]);
});

test('the hook and the shell rules use the approval question', () => {
  const r = repo();
  const profile = r.profile();
  assert.deepEqual(shellDecision(profile, 'pnpm hk approve harness.json'), { decision: 'ask', reason: prompts[0] });
  const out = preTool(profile, { hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: `${r.root}/harness.json` } });
  assert.equal((out as { hookSpecificOutput: { permissionDecisionReason: string } }).hookSpecificOutput.permissionDecisionReason, prompts[0]);
});
