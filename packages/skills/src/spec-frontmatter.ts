const ALLOWED = ['name', 'description', 'license', 'compatibility', 'allowed-tools'];

type Block = { key: string; lines: string[] };

const split = (frontmatter: string): Block[] => {
  const blocks: Block[] = [];
  for (const line of frontmatter.split(/\r?\n/)) {
    const kv = /^([A-Za-z0-9_-]+):/.exec(line);
    if (kv) blocks.push({ key: kv[1]!, lines: [line] });
    else if (blocks.length > 0 && /^[ \t]+\S/.test(line)) blocks.at(-1)!.lines.push(line);
  }
  return blocks;
};

const folded = (block: Block): string => {
  const [first, ...rest] = block.lines;
  const inline = first!.slice(first!.indexOf(':') + 1).trim().replace(/^[>|][+-]?$/, '');
  const value = [inline, ...rest.map((l) => l.trim())].filter((s) => s !== '').join(' ').replace(/^(["'])(.*)\1$/, '$2');
  return JSON.stringify(value);
};

/**
 * Builds a spec-valid front matter. Known keys stay. Unknown keys move under `metadata`. A missing name or description is added.
 * @param frontmatter - The raw front matter of a SKILL.md, with its --- lines, or an empty string.
 * @param name - The name to use when the front matter has none.
 * @param description - The description to use when the front matter has none.
 * @returns The new front matter, with its --- lines.
 */
export function specFrontmatter(frontmatter: string, name: string, description: string): string {
  const blocks = split(frontmatter);
  const known = (key: string) => blocks.find((b) => b.key === key)?.lines ?? [];
  const field = (key: string, value: string) => (known(key).length > 0 ? known(key) : [`${key}: ${JSON.stringify(value)}`]);
  const meta = known('metadata');
  const moved = blocks.filter((b) => b.key !== 'metadata' && !ALLOWED.includes(b.key)).map((b) => `  ${b.key}: ${folded(b)}`);
  const metadata = meta.length > 0 || moved.length > 0 ? [...(meta.length > 0 ? meta : ['metadata:']), ...moved] : [];
  const rest = ALLOWED.slice(2).flatMap(known);
  return ['---', ...field('name', name), ...field('description', description), ...rest, ...metadata, '---'].join('\n');
}
