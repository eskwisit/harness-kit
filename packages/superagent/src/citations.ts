import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const CITE_SRC = '([\\w@][\\w./@-]*\\.[a-z]{1,5}):(\\d+)';
const CITE = new RegExp(CITE_SRC, 'g');

export function citations(report: string, dir: string): { ok: boolean; out: string } {
  const text = report.trim();
  if (/^NONE\b/m.test(text) && !new RegExp(CITE_SRC).test(text)) return { ok: true, out: '' };
  const cites = [...text.matchAll(CITE)];
  if (!cites.length) return { ok: false, out: 'no path:line citation: each fact must cite the code' };
  const bad = cites.filter(([, file = '', line = '0']) => !lineExists(join(dir, file), Number(line)));
  return bad.length
    ? { ok: false, out: `citations that do not exist: ${bad.map((b) => b[0]).join(', ')}` }
    : { ok: true, out: '' };
}

function lineExists(file: string, line: number): boolean {
  if (!existsSync(file) || !statSync(file).isFile() || line < 1) return false;
  const lines = readFileSync(file, 'utf8').split('\n');
  return (lines.at(-1) === '' ? lines.length - 1 : lines.length) >= line;
}
