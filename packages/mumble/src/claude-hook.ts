import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readConfig, repoVoice, steLexicon, writeConfig, EXEMPT } from './config.ts';
import { feedback, measure } from './discipline.ts';
import { readsOriginal, shrinkDeep } from './shrink.ts';
import { parseSwitch, reminder, section, SHRINK_NOTE, VOICES, type Voice } from './voice.ts';

type Input = {
  hook_event_name?: string;
  session_id?: string;
  cwd?: string;
  prompt?: string;
  transcript_path?: string;
  tool_name?: string;
  tool_input?: unknown;
  tool_response?: unknown;
};

const stateFile = (session: string, name = 'feedback.txt') => {
  const dir = join(tmpdir(), 'mumble', session.replace(/[^\w-]/g, '_'));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return join(dir, name);
};

function sessionVoice(input: Input, session: string): Voice {
  const file = stateFile(session, 'voice.txt');
  const set = existsSync(file) ? (readFileSync(file, 'utf8').trim() as Voice) : null;
  return set && VOICES.includes(set) ? set : (repoVoice(input.cwd) ?? readConfig().voice);
}

const reply = (event: string, extra: Record<string, unknown>) =>
  JSON.stringify({ hookSpecificOutput: { hookEventName: event, ...extra } });

export function handle(input: Input): string {
  const session = input.session_id ?? 'default';
  const event = input.hook_event_name ?? '';
  const cfg = { ...readConfig(), voice: sessionVoice(input, session) };
  if (event === 'SessionStart') return reply(event, { additionalContext: section(cfg.voice, SHRINK_NOTE) });
  if (event === 'UserPromptSubmit') {
    const next = parseSwitch(input.prompt ?? '');
    if (next) {
      writeConfig({ voice: next });
      writeFileSync(stateFile(session, 'voice.txt'), next);
    }
    const voice = next ?? cfg.voice;
    const file = stateFile(session);
    const fb = existsSync(file) ? readFileSync(file, 'utf8') : '';
    writeFileSync(file, '');
    const text = `${reminder(voice)}${fb}`;
    return text ? reply(event, { additionalContext: text }) : '';
  }
  if (event === 'Stop') {
    const text = lastReply(input.transcript_path);
    if (text) writeFileSync(stateFile(session), feedback(cfg.voice, measure(text, steLexicon()), steLexicon()));
    return '';
  }
  if (event === 'PostToolUse' && !EXEMPT.has(String(input.tool_name ?? '').toLowerCase()) && !readsOriginal(input.tool_input)) {
    const r = shrinkDeep(session, input.tool_response, { limit: cfg.limit }, input.cwd);
    return r.changed ? reply(event, { updatedToolOutput: r.value }) : '';
  }
  return '';
}

function safeParse(line: string): unknown {
  try {
    return line.startsWith('{') ? JSON.parse(line) : {};
  } catch {
    return {};
  }
}

export function lastReply(path?: string): string {
  if (!path || !existsSync(path)) return '';
  const lines = readFileSync(path, 'utf8').trim().split('\n').reverse();
  for (const line of lines) {
    const e = safeParse(line) as { type?: string; message?: { content?: { type?: string; text?: string }[] | string } };
    if (e.type !== 'assistant') continue;
    const c = e.message?.content;
    const text = typeof c === 'string' ? c : (c ?? []).filter((p) => p.type === 'text').map((p) => p.text).join('\n');
    if (text.trim()) return text;
  }
  return '';
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop() ?? '\0')) {
  const input = JSON.parse(readFileSync(0, 'utf8') || '{}') as Input;
  const out = handle(input);
  if (out) process.stdout.write(out);
}
