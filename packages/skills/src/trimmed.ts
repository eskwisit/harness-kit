import { specFrontmatter } from './spec-frontmatter.ts';
import { harnessLine } from './types.ts';

const level = (line: string) => /^(#{1,6})\s/.exec(line)?.[1]?.length ?? 0;

function dropEmptyHeadings(lines: string[]): string[] {
  const body = (i: number) => lines.slice(i + 1).find((l) => l.trim() !== '');
  const at = lines.findIndex((l, i) => {
    if (!level(l)) return false;
    const next = body(i);
    return next === undefined || (level(next) > 0 && level(next) <= level(l));
  });
  return at < 0 ? lines : dropEmptyHeadings(lines.filter((_, i) => i !== at));
}

const hasTitle = (lines: string[]): boolean => {
  let fenced = false;
  return lines.some((l) => (/^\s*```/.test(l) ? ((fenced = !fenced), false) : !fenced && /^#\s/.test(l)));
};

const collapse = (lines: string[]): string[] =>
  lines.filter((l, i) => l.trim() !== '' || (i > 0 && lines[i - 1]!.trim() !== '')).slice(0);

/**
 * Builds the trimmed text of a SKILL.md.
 * @param parts - The raw front matter, the name, the description and the kept prose lines.
 * @returns The new text: front matter, title, description, the harness line and the kept prose.
 */
export function trimmed(parts: { frontmatter: string; name: string; description: string; kept: string[] }): string {
  const kept = collapse(dropEmptyHeadings(collapse(parts.kept))).join('\n').trim();
  const title = hasTitle(parts.kept) ? '' : `# ${parts.name}`;
  const frontmatter = specFrontmatter(parts.frontmatter, parts.name, parts.description);
  const blocks = [frontmatter, title, parts.description, harnessLine(parts.name), kept].filter((b) => b !== '');
  return `${blocks.join('\n\n')}\n`;
}
