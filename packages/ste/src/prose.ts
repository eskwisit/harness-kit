export type Sentence = { line: number; end: number; text: string; table: boolean };

const FENCE = /^\s*(```|~~~)/;

export function sentences(markdown: string): Sentence[] {
  const out: Sentence[] = [];
  let fenced = false;
  let para: { line: number; end: number; parts: string[] } | null = null;
  const flush = () => {
    if (para) out.push(...split(para.parts.join(' '), para.line, para.end));
    para = null;
  };
  markdown.split('\n').forEach((raw, i) => {
    if (FENCE.test(raw)) {
      fenced = !fenced;
      flush();
      return;
    }
    if (fenced || /^\s*(<!--|<\/?[a-z])/.test(raw)) return;
    const line = clean(raw);
    if (!line.trim()) return flush();
    if (/^\s*\|/.test(raw)) {
      flush();
      raw.split('|').map(clean).filter((c) => c.trim() && !/^[\s:-]+$/.test(c)).forEach((c) => out.push({ line: i + 1, end: i + 1, text: c.trim(), table: true }));
      return;
    }
    if (/^\s*(#{1,6}\s|[-*+]\s|\d+\.\s)/.test(raw)) flush();
    para ??= { line: i + 1, end: i + 1, parts: [] };
    para.end = i + 1;
    para.parts.push(line.replace(/^\s*(#{1,6}|[-*+]|\d+\.)\s+/, ''));
  });
  flush();
  return out;
}

function clean(text: string): string {
  return text
    .replace(/`[^`]*`/g, ' CODE ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' CODE ')
    .replace(/[*_~]{1,3}/g, '');
}

function split(text: string, line: number, end: number): Sentence[] {
  return text
    .split(/(?<=[.!?:])\s+(?=[A-Z0-9])/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => ({ line, end, text: s, table: false }));
}

export function words(text: string): string[] {
  return text.match(/[A-Za-z][A-Za-z'’-]*/g) ?? [];
}
