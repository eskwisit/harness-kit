import type { Dictionary, Rejected } from './dictionary.ts';

type Item = { str: string; transform: number[] };
type Row = { y: number; word: string; alt: string };

const HEAD = /^([A-Za-z][A-Za-z' .-]*?)\s*\((n|v|adj|adv|prep|conj|pron|art|prefix)\)\s*(,?)\s*(?:\(also ([A-Z ,]+)\))?$/;
const FORM = /^\(?(?:also\s+)?([A-Z][A-Z'-]*(?:,\s*[A-Z][A-Z'-]*)*)\)?,?$/;
const POS_ONLY = /^\((n|v|adj|adv|prep|conj|pron|art)\),?$/;
const ALT = /([A-Z][A-Z' -]*?)\s*\((?:n|v|adj|adv|prep|conj|pron|art)\)/g;

export async function extract(pdf: string): Promise<Dictionary> {
  const lib = (await import(['pdfjs-dist', 'legacy', 'build', 'pdf.mjs'].join('/'))) as {
    getDocument: (o: object) => { promise: Promise<{ numPages: number; getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: Item[] }> }> }> };
  };
  const doc = await lib.getDocument({ url: pdf, verbosity: 0 }).promise;
  const rows: Row[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const items = (await (await doc.getPage(n)).getTextContent()).items;
    if (isDictionaryPage(items)) rows.push(...pageRows(items));
  }
  return parse(rows, pdf);
}

function isDictionaryPage(items: Item[]): boolean {
  const text = items.map((i) => i.str).join(' ');
  return /Part\s*2\s*-\s*Dictionary/.test(text) && /ALTERNATIVES/.test(text);
}

function pageRows(items: Item[]): Row[] {
  const rows = new Map<number, Row>();
  for (const i of items) {
    const [x = 0, y = 0] = [i.transform[4], Math.round(i.transform[5] ?? 0)];
    if (!i.str.trim() || y > 700 || y < 70 || x >= 285) continue;
    const row = rows.get(y) ?? { y, word: '', alt: '' };
    if (x < 150) row.word += i.str;
    else row.alt += ` ${i.str}`;
    rows.set(y, row);
  }
  return [...rows.values()]
    .sort((a, b) => b.y - a.y)
    .map((r) => ({ ...r, word: r.word.replace(/\s+/g, ' ').trim(), alt: r.alt.replace(/\s+/g, ' ').trim() }));
}

export function parse(rows: Row[], source: string): Dictionary {
  const approved = new Set<string>();
  const rejected: Record<string, Rejected> = {};
  let current: { word: string; ok: boolean; open: boolean; pos: string } | null = null;
  for (const row of merge(rows)) {
    const head = HEAD.exec(row.word);
    if (head) {
      const word = head[1]!.trim();
      const ok = word === word.toUpperCase();
      current = { word: word.toLowerCase(), ok, open: head[3] === ',', pos: head[2]! };
      if (ok) approved.add(current.word);
      for (const f of head[4]?.split(',') ?? []) if (f.trim()) approved.add(f.trim().toLowerCase());
    } else if (current?.ok && current.open && FORM.test(row.word)) {
      for (const f of FORM.exec(row.word)![1]!.split(',')) approved.add(f.trim().toLowerCase());
      current.open = row.word.endsWith(',') || row.word.startsWith('(');
    }
    if (current && !current.ok) addAlternatives(rejected, current.word, current.pos, row.alt);
  }
  return { source, approved: [...approved].sort(), rejected };
}

function merge(rows: Row[]): Row[] {
  const out: Row[] = [];
  for (const row of rows) {
    const prev = out.at(-1);
    if (prev && POS_ONLY.test(row.word) && !HEAD.test(prev.word)) {
      prev.word = `${prev.word} ${row.word}`;
      prev.alt = `${prev.alt} ${row.alt}`.trim();
    } else out.push({ ...row });
  }
  return out;
}

function addAlternatives(rejected: Record<string, Rejected>, word: string, pos: string, alt: string) {
  const entry = (rejected[word] ??= { pos: [], alt: [] });
  if (!entry.pos.includes(pos)) entry.pos.push(pos);
  const list = entry.alt;
  for (const m of alt.matchAll(ALT)) {
    const a = m[1]!.trim().toLowerCase();
    if (a && !list.includes(a)) list.push(a);
  }
}
