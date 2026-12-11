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
    assert.deepEqual(checkProse(`# Q\n\n${p.replace(/\S+\.(json|md)\b/g, 'file')}\n`, opts), [], p);
  }
});

test('the approval question names the files of the command', () => {
  assert.equal(prompts[2], 'Let the agent change harness.json, AGENTS.md? These files must have your approval.');
  assert.equal(prompts[0], 'Let the agent change harness.json? This file must have your approval.');
});

test('the hook and the shell rules use the approval question', () => {
  const r = repo();
  const profile = r.profile();
  assert.deepEqual(shellDecision(profile, 'pnpm hk approve harness.json'), { decision: 'ask', reason: prompts[0] });
  const out = preTool(profile, { hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: `${r.root}/harness.json` } });
  assert.equal((out as { hookSpecificOutput: { permissionDecisionReason: string } }).hookSpecificOutput.permissionDecisionReason, prompts[0]);
});
