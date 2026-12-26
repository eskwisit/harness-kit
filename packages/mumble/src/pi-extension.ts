import { readConfig, repoVoice, steLexicon, writeConfig, EXEMPT } from './config.ts';
import { feedback, measure } from './discipline.ts';
import { addToSystem, remind } from './payload.ts';
import { readsOriginal, shrinkWithOriginal } from './shrink.ts';
import { parseSwitch, reminder, section, SHRINK_NOTE, VOICES, type Voice } from './voice.ts';

type Content = { type?: string; text?: string };
type Event = { prompt?: string; payload?: Record<string, unknown>; message?: { role?: string; content?: Content[] }; toolName?: string; input?: unknown; content?: Content[] };
type Ctx = { cwd?: string; ui?: { notify?: (text: string, kind: string) => void } };
type Pi = {
  on: (event: string, handler: (event: Event, ctx?: Ctx) => unknown) => void;
  registerCommand?: (name: string, def: { description: string; handler: (args: string, ctx: Ctx) => Promise<void> }) => void;
};

export function finalText(message: Event['message']): string {
  if (message?.role !== 'assistant' || !Array.isArray(message.content)) return '';
  if (message.content.some((c) => c?.type === 'toolCall' || c?.type === 'tool_use')) return '';
  return message.content.filter((c) => c?.type === 'text').map((c) => c.text ?? '').join('\n').trim();
}

type State = { session: string; voice: Voice; memory: Map<string, string>; pending: string };

const fresh = (): State => ({ session: `pi-${process.pid}-${Date.now()}`, voice: repoVoice() ?? readConfig().voice, memory: new Map(), pending: '' });

function onPrompt(state: State, e: Event) {
  const next = parseSwitch(e.prompt ?? '');
  if (!next) return;
  state.voice = next;
  writeConfig({ voice: next });
}

function onRequest(state: State, e: Event) {
  const payload = e.payload;
  if (!payload || typeof payload !== 'object') return undefined;
  const added = addToSystem(payload, section(state.voice, SHRINK_NOTE));
  const r = remind(payload, reminder(state.voice), state.memory, state.pending);
  if (r.fresh) state.pending = '';
  return added || r.changed ? payload : undefined;
}

function onToolResult(state: State, e: Event, cwd?: string) {
  if (EXEMPT.has(String(e.toolName ?? '').toLowerCase()) || !Array.isArray(e.content) || readsOriginal(e.input)) return undefined;
  const text = e.content.filter((c) => c?.type === 'text').map((c) => c.text ?? '').join('\n');
  const short = text ? shrinkWithOriginal(state.session, text, { limit: readConfig().limit }, cwd) : null;
  return short ? { content: [{ type: 'text', text: short }, ...e.content.filter((c) => c?.type !== 'text')] } : undefined;
}

async function onCommand(state: State, args: string, ctx: Ctx) {
  const next = String(args ?? '').trim().toLowerCase() as Voice;
  if (VOICES.includes(next)) {
    state.voice = next;
    writeConfig({ voice: next });
  }
  ctx?.ui?.notify?.(`Mumble voice: ${state.voice}`, 'info');
}

export default function mumble(pi: Pi) {
  let state = fresh();
  pi.on('session_start', () => {
    state = fresh();
  });
  pi.on('before_agent_start', (e) => onPrompt(state, e));
  pi.on('before_provider_request', (e) => onRequest(state, e));
  pi.on('message_end', (e) => {
    const text = finalText(e.message);
    if (text) state.pending = feedback(state.voice, measure(text, steLexicon()), steLexicon());
  });
  pi.on('tool_result', (e, ctx) => onToolResult(state, e, ctx?.cwd));
  pi.registerCommand?.('mumble', { description: `Mumble voice: ${VOICES.join('|')}`, handler: (args, ctx) => onCommand(state, args, ctx) });
}
