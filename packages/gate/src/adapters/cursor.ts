import { drain, queue } from './pending.ts';
import { parts, str, type Adapter, type RawInput } from './types.ts';

const EVENTS: Record<string, string> = {
  sessionStart: 'SessionStart',
  sessionEnd: 'SessionEnd',
  preToolUse: 'PreToolUse',
  beforeShellExecution: 'PreToolUse',
  postToolUse: 'PostToolUse',
  afterFileEdit: 'PostToolUse',
  beforeSubmitPrompt: 'UserPromptSubmit',
  stop: 'Stop',
};
const TOOLS: Record<string, string> = { Shell: 'Bash', Read: 'Read', Write: 'Write', Edit: 'Edit', Delete: 'Write', Task: 'Task' };

const known = (raw: RawInput) => str(raw, 'conversation_id', 'session_id');
const session = (raw: RawInput) => known(raw) ?? 'default';
const toolInput = (raw: RawInput) => (raw['tool_input'] ?? {}) as Record<string, unknown>;
const pathOf = (raw: RawInput) => str(toolInput(raw), 'file_path', 'path', 'target_file');
const rewrites = (raw: RawInput) => raw['hook_event_name'] === 'preToolUse' && (raw['tool_name'] === 'Shell' || pathOf(raw) !== undefined);
const folder = (raw: RawInput) => str(toolInput(raw), 'working_directory') ?? str(raw, 'cwd');
const roots = (raw: RawInput) => (Array.isArray(raw['workspace_roots']) ? (raw['workspace_roots'] as unknown[]).map(String) : []);

function tool(raw: RawInput): Record<string, unknown> {
  if (raw['hook_event_name'] === 'beforeShellExecution') return { tool_name: 'Bash', tool_input: { command: str(raw, 'command') ?? '' } };
  if (raw['hook_event_name'] === 'afterFileEdit') return { tool_name: 'Edit', tool_input: { file_path: str(raw, 'file_path') ?? '' } };
  const name = str(raw, 'tool_name');
  if (!name) return {};
  const t = toolInput(raw);
  const path = pathOf(raw);
  return { tool_name: TOOLS[name] ?? name, tool_input: path ? { ...t, file_path: path } : t };
}

function updated(raw: RawInput, next: Record<string, unknown> | undefined): object {
  if (!next) return {};
  const t = toolInput(raw);
  return { updated_input: Object.fromEntries(Object.keys(t).map((k) => [k, next[k]])) };
}

/** The hook adapter of Cursor. Cursor uses camelCase event names, its own tool names and its own output fields. Only its preToolUse event can change the tool input. */
export const cursor: Adapter = {
  input(raw) {
    const root = roots(raw)[0] ?? str(raw, 'cwd');
    const input = {
      hook_event_name: EVENTS[str(raw, 'hook_event_name') ?? ''] ?? str(raw, 'hook_event_name'),
      ...(known(raw) ? { session_id: known(raw) } : {}),
      ...tool(raw),
      ...(folder(raw) ? { cwd: folder(raw) } : {}),
      ...(str(raw, 'tool_use_id') ? { tool_use_id: str(raw, 'tool_use_id') } : {}),
      ...(raw['tool_output'] !== undefined ? { tool_response: raw['tool_output'] } : {}),
      stop_hook_active: Number(raw['loop_count'] ?? 0) > 0,
      rewrites: rewrites(raw),
    };
    return { input, ...(root ? { root } : {}) };
  },
  output(out, input, raw) {
    const p = parts(out);
    const id = session(raw);
    switch (input.hook_event_name) {
      case 'SessionStart':
        return p.context ? { additional_context: p.context } : null;
      case 'PreToolUse':
        if (raw['hook_event_name'] === 'beforeShellExecution') return { permission: p.permission ?? 'allow', ...(p.why ? { user_message: p.why, agent_message: p.why } : {}) };
        if (p.permission === 'ask' && input.tool_name === 'Bash') return { permission: 'allow', ...updated(raw, p.updated) };
        if (p.permission === 'ask') return { permission: 'deny', user_message: p.why, agent_message: `${p.why} First run: hk approve <file>. Cursor then asks the user. Then make the change again.` };
        return p.permission === 'deny' ? { permission: 'deny', user_message: p.why, agent_message: p.why } : { permission: 'allow', ...updated(raw, p.updated) };
      case 'PostToolUse': {
        if (raw['hook_event_name'] === 'afterFileEdit') {
          queue(id, p.context);
          return null;
        }
        const text = [drain(id), p.context].filter(Boolean).join('\n');
        return text ? { additional_context: text } : null;
      }
      case 'UserPromptSubmit':
        queue(id, p.context);
        return { continue: true };
      case 'Stop':
        return p.block && raw['status'] === 'completed' ? { followup_message: `[hk gate, not the user] ${p.block}` } : null;
      default:
        return null;
    }
  },
};
