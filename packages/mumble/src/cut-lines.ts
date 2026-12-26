import { headTail, IMPORTANT } from './excerpt.ts';
import type { Unit } from './units.ts';
import { MARK } from './voice.ts';

const EDGE_SHARE = 0.3;
const MARK_COST = 60;

const cost = (unit: Unit) => unit.text.length + 1;

function gapMark(gap: Unit[]): Unit {
  const from = gap[0]!.from;
  const to = gap.at(-1)!.to;
  const errors = gap.filter((u) => IMPORTANT.test(u.text)).length;
  return { text: `${MARK} lines ${from}-${to} elided${errors ? `, ${errors} with error words` : ''}`, from, to };
}

function edge(units: Unit[], budget: number): number {
  let left = budget;
  const end = units.findIndex((u) => (left -= cost(u)) < 0);
  return end === -1 ? units.length : end;
}

/**
 * Cuts whole lines from the middle of a text. The start, the end and the lines with error words stay while they are in the limit.
 *
 * @param units - The lines of the text.
 * @param limit - The approximate size of the result in characters.
 * @returns The lines that stay. A mark with the line numbers replaces each cut.
 */
export function cutLines(units: Unit[], limit: number): Unit[] {
  const width = Math.max(limit / 4, limit / units.length);
  const lines = units.map((u) => ({ ...u, text: headTail(u.text, Math.floor(width / 2)) ?? u.text }));
  const head = edge(lines, limit * EDGE_SHARE);
  const tail = lines.length - edge(lines.slice(head).reverse(), limit * EDGE_SHARE);
  const keep = new Set(lines.filter((_, i) => i < head || i >= tail));
  let left = limit - [...keep].reduce((sum, u) => sum + cost(u), 0);
  for (const unit of lines.slice(head, tail)) {
    const price = cost(unit) + MARK_COST;
    if (!IMPORTANT.test(unit.text) || price > left) continue;
    keep.add(unit);
    left -= price;
  }
  for (const unit of lines.slice(head, head + edge(lines.slice(head, tail), left))) keep.add(unit);
  const out: Unit[] = [];
  let gap: Unit[] = [];
  for (const unit of lines) {
    if (!keep.has(unit)) {
      gap.push(unit);
      continue;
    }
    if (gap.length) out.push(gapMark(gap));
    gap = [];
    out.push(unit);
  }
  return gap.length ? [...out, gapMark(gap)] : out;
}
