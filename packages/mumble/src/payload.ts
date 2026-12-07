import { MARK } from './voice.ts';

type Part = { type?: string; text?: string; cache_control?: unknown };
type Holder = Record<string, unknown>;

export const CLAUDE_CODE_LINE = "You are Claude Code, Anthropic's official CLI for Claude.";
const TEXT_TYPES = new Set([undefined, 'text', 'input_text']);

function addTo(holder: Holder, key: string, section: string): boolean {
  const value = holder[key];
  if (typeof value === 'string') {
    if (!value.includes(section)) holder[key] = `${section}\n\n${value}`;
    return true;
  }
  if (!Array.isArray(value)) return false;
  const parts = (value as Part[]).filter((p) => p && typeof p.text === 'string' && TEXT_TYPES.has(p.type));
  if (!parts.length) return false;
  if (parts.some((p) => p.text!.includes(section))) return true;
  const part = parts[parts.length - 1]!;
  if (part.text!.trim() === CLAUDE_CODE_LINE) {
    value.splice(value.indexOf(part) + 1, 0, { type: 'text', text: section, ...(part.cache_control ? { cache_control: part.cache_control } : {}) });
    return true;
  }
  part.text = `${section}\n\n${part.text}`;
  return true;
}

export function addToSystem(payload: Holder, section: string): boolean {
  if (!section) return false;
  if (payload['system'] !== undefined) return addTo(payload, 'system', section);
  if (typeof payload['instructions'] === 'string') return addTo(payload, 'instructions', section);
  const si = payload['systemInstruction'] as Holder | string | undefined;
  if (si !== undefined) return si && typeof si === 'object' && Array.isArray(si['parts']) ? addTo(si, 'parts', section) : addTo(payload, 'systemInstruction', section);
  for (const key of ['messages', 'input']) {
    const first = (payload[key] as Holder[] | undefined)?.[0];
    if (first && (first['role'] === 'system' || first['role'] === 'developer')) return addTo(first, 'content', section);
  }
  return false;
}

const isToolPart = (c: Part & { functionResponse?: unknown }) => c?.type === 'tool_result' || c?.functionResponse !== undefined;

function humans(payload: Holder): { message: Holder; field: string }[] {
  const out: { message: Holder; field: string }[] = [];
  for (const [list, field] of [['messages', 'content'], ['input', 'content'], ['contents', 'parts']] as const) {
    for (const m of (payload[list] as Holder[] | undefined) ?? []) {
      const content = m?.[field];
      if (m?.['role'] !== 'user') continue;
      if (Array.isArray(content) ? (content as Part[]).some(isToolPart) : typeof content !== 'string') continue;
      out.push({ message: m, field });
    }
  }
  return out;
}

const textOf = (c: unknown) => (typeof c === 'string' ? c : Array.isArray(c) ? (c as Part[]).map((p) => p?.text ?? '').join('\n') : '');

function withLine(content: unknown, line: string, field: string): unknown {
  if (typeof content === 'string') return `${content}\n\n${line}`;
  const list = content as Part[];
  if (field === 'parts') return [...list, { text: line }];
  return [...list, { type: list.some((c) => c?.type === 'input_text') ? 'input_text' : 'text', text: line }];
}

export function remind(payload: Holder, base: string, memory: Map<string, string>, feedback: string): { changed: boolean; fresh: boolean } {
  if (!base) return { changed: false, fresh: false };
  const list = humans(payload);
  let fresh = false;
  list.forEach(({ message, field }, i) => {
    const text = textOf(message[field]);
    if (text.includes(MARK)) return;
    const key = `${i}:${text.length}:${text.slice(0, 64)}`;
    let line = memory.get(key);
    if (line === undefined) {
      line = i === list.length - 1 ? base + feedback : base;
      memory.set(key, line);
      fresh = true;
    }
    message[field] = withLine(message[field], line, field);
  });
  return { changed: list.length > 0, fresh };
}
