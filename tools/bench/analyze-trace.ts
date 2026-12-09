import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** One model call of a run: its tokens and the tool calls it made. */
export type Turn = { input: number; output: number; calls: string[] };

/** The token use of one run, from its stream-json trace. */
export type TraceStats = { turns: Turn[]; toolResultChars: number; toolResults: { call: string; chars: number }[]; replyChars: number };

type Block = { type?: string; text?: string; name?: string; id?: string; tool_use_id?: string; input?: Record<string, unknown>; content?: unknown };
type Event = { type?: string; message?: { id?: string; content?: Block[] | string; usage?: Record<string, number> } };

const label = (b: Block) => `${b.name ?? 'tool'}${b.input?.['command'] ? `: ${String(b.input['command']).slice(0, 60)}` : b.input?.['file_path'] ? `: ${String(b.input['file_path']).split('/').pop()}` : ''}`;
const size = (c: unknown): number => (typeof c === 'string' ? c.length : Array.isArray(c) ? c.reduce((n: number, x) => n + size((x as Block).text ?? (x as Block).content ?? ''), 0) : 0);

/**
 * Reads a stream-json trace of `claude -p`.
 * @param text - The trace, one JSON event on each line.
 * @returns The model calls, the size of each tool result and the size of the text replies.
 */
export function analyzeTrace(text: string): TraceStats {
  const turns = new Map<string, Turn>();
  const names = new Map<string, string>();
  const toolResults: { call: string; chars: number }[] = [];
  let replyChars = 0;
  for (const line of text.split('\n')) {
    if (!line.startsWith('{')) continue;
    const e = JSON.parse(line) as Event;
    const blocks = Array.isArray(e.message?.content) ? e.message.content : [];
    if (e.type === 'assistant' && e.message) {
      const id = e.message.id ?? String(turns.size);
      const u = e.message.usage ?? {};
      const turn = turns.get(id) ?? { input: (u['input_tokens'] ?? 0) + (u['cache_read_input_tokens'] ?? 0) + (u['cache_creation_input_tokens'] ?? 0), output: u['output_tokens'] ?? 0, calls: [] };
      for (const b of blocks) {
        if (b.type === 'tool_use') {
          turn.calls.push(label(b));
          names.set(b.id ?? '', label(b));
        }
        if (b.type === 'text') replyChars += b.text?.length ?? 0;
      }
      turns.set(id, turn);
    }
    if (e.type === 'user') for (const b of blocks) if (b.type === 'tool_result') toolResults.push({ call: names.get(b.tool_use_id ?? '') ?? 'tool', chars: size(b.content) });
  }
  return { turns: [...turns.values()], toolResultChars: toolResults.reduce((n, r) => n + r.chars, 0), toolResults, replyChars };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const file of process.argv.slice(2)) {
    const s = analyzeTrace(readFileSync(file, 'utf8'));
    console.log(`== ${file.split('/').pop()}: ${s.turns.length} calls, tool results ${s.toolResultChars} chars, replies ${s.replyChars} chars`);
    s.turns.forEach((t, i) => console.log(`  ${i + 1}. in ${Math.round(t.input / 100) / 10}k out ${t.output} ${t.calls.join(' | ')}`));
    for (const r of s.toolResults.filter((x) => x.chars > 500)) console.log(`  big result: ${r.call} ${r.chars} chars`);
  }
}
