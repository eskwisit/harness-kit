import { drain, newPrompt, queue } from './pending.ts';
import { parts, str, type Adapter, type RawInput } from './types.ts';

const TOOLS: Record<string, string> = { run_command: 'Bash', read_file: 'Read', edit_file: 'Edit', write_file: 'Write', invoke_subagent: 'Task' };

const known = (raw: RawInput) => str(raw, 'conversationId');
const session = (raw: RawInput) => known(raw) ?? 'default';

function toolInput(name: string, args: Record<string, unknown>): Record<string, unknown> {
  if (name === 'run_command') return { ...args, command: str(args, 'CommandLine') ?? '' };
  if (name === 'invoke_subagent') {
    const first = (Array.isArray(args['Subagents']) ? args['Subagents'][0] : undefined) as Record<string, unknown> | undefined;
    return { ...args, description: str(first, 'Prompt'), subagent_type: str(first, 'TypeName', 'Role') };
  }
  return str(args, 'Path') ? { ...args, file_path: str(args, 'Path') } : args;
}

function event(raw: RawInput): string {
  const name = str(raw, 'hookEventName') ?? '';
  if (name !== 'PreInvocation') return name;
  return newPrompt(session(raw), str(raw, 'lastUserInput') ?? '') ? 'UserPromptSubmit' : name;
}

const inject = (text: string) => (text ? { injectSteps: [{ systemMessage: { systemMessage: text } }] } : null);

/** The hook adapter of Antigravity. Antigravity uses camelCase fields, its own tool names and steps that it injects before a model call. hk has no proof that Antigravity uses a changed tool input, so the session guard denies. */
export const antigravity: Adapter = {
  input(raw) {
    const call = (raw['toolCall'] ?? {}) as { id?: string; name?: string; args?: Record<string, unknown> };
    const paths = Array.isArray(raw['workspacePaths']) ? (raw['workspacePaths'] as unknown[]).map(String) : [];
    const root = paths[0] ?? str(raw, 'cwd');
    const input = {
      hook_event_name: event(raw),
      ...(known(raw) ? { session_id: known(raw) } : {}),
      ...(call.name ? { tool_name: TOOLS[call.name] ?? call.name, tool_input: toolInput(call.name, call.args ?? {}) } : {}),
      ...(call.id ? { tool_use_id: call.id } : {}),
      ...(str(raw, 'error') ? { tool_response: { error: str(raw, 'error') } } : {}),
      stop_hook_active: raw['continuationActive'] === true,
      rewrites: false,
    };
    return { input, ...(root ? { root } : {}) };
  },
  output(out, input, raw) {
    const p = parts(out);
    const id = session(raw);
    switch (input.hook_event_name) {
      case 'PreToolUse':
        return p.permission === 'deny' || p.permission === 'ask' ? { decision: p.permission, reason: p.why } : { decision: 'allow' };
      case 'PostToolUse':
        queue(id, p.context);
        return {};
      case 'Stop':
        return p.block ? { decision: 'continue', reason: p.block } : { decision: 'stop' };
      case 'SessionStart':
      case 'UserPromptSubmit':
      case 'PreInvocation':
        return inject([drain(id), p.context].filter(Boolean).join('\n'));
      default:
        return null;
    }
  },
};
