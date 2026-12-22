const GOTCHA = /^- (.+?) \(\d{4}-\d{2}-\d{2}(?:, seen (\d+))?\)$/;

const parse = (line: string): { key: string; seen: number } | undefined => {
  const m = GOTCHA.exec(line);
  return m?.[1] ? { key: m[1], seen: m[2] ? Number(m[2]) : 1 } : undefined;
};

/**
 * Tells if a path is a notes markdown file of the notes tree.
 * @param path - The path relative to the repo root.
 * @returns True for a `.md` file under `.agents/notes/`.
 */
export const isNotesFile = (path: string): boolean => /^\.agents\/notes\/.+\.md$/.test(path);

/**
 * Merges the text of a notes file from two sides. The result has the lines of ours in their order, then the new lines of theirs.
 * Two gotcha lines that differ only in the date or the seen counter count as one line: the one with the higher seen counter stays, at the place of ours.
 * @param ours - The text of our side.
 * @param theirs - The text of their side.
 * @returns The merged text, with one final newline, or an empty text when both sides are empty.
 */
export function mergeNoteLines(ours: string, theirs: string): string {
  const merged = ours.split('\n').filter((l) => l.trim() !== '');
  const index = new Map<string, number>();
  merged.forEach((l, i) => {
    const g = parse(l);
    if (g && !index.has(g.key)) index.set(g.key, i);
  });
  for (const line of theirs.split('\n')) {
    if (line.trim() === '') continue;
    const g = parse(line);
    const at = g ? index.get(g.key) : merged.indexOf(line);
    if (at === undefined || at < 0) {
      merged.push(line);
      if (g) index.set(g.key, merged.length - 1);
    } else if (g && g.seen > (parse(merged[at]!)?.seen ?? 0)) merged[at] = line;
  }
  return merged.length ? `${merged.join('\n')}\n` : '';
}
