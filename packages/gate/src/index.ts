export { CHECKS, runChecks, type Finding, type RunOptions } from './checks/index.ts';
export { format, gate, type GateOptions, type Proof, type Step } from './gate.ts';
export { commands } from './commands.ts';
export { plugin } from './plugin.ts';
export { claudeHook, MAX_BLOCKS, postTool, preTool, stop, type HookInput, type HookState } from './claude-hook.ts';
export { approve, APPROVE_COMMAND, approvedPaths, commandKey, grant, takeGrants } from './approvals.ts';
export { RAW_COMMIT, shellDecision, type ShellDecision } from './shell-rules.ts';
export { ADAPTERS, agentHook, HOOK_AGENTS, patchPaths, type Adapter, type RawInput } from './adapters/index.ts';
