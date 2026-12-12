import { type SkillHarness } from './types.ts';

/** The parts of a SKILL.md: the harness data, the raw front matter and the prose that stays. */
export type ParsedSkill = Omit<SkillHarness, 'name' | 'description'> & { name: string; description: string; frontmatter: string; kept: string[] };

const SHELL = /^```\s*(sh|bash|shell|console|zsh)\s*$/i;
const FENCE = /^\s*```/;
const RULE = /^(do not|don't|never|always|must|use|prefer|avoid|only)\b/i;
const FORBID = /(?:do not|don't|never) (?:use|import|call|write|add) `([^`]+)`/i;
const HARNESS_LINE = /^Harness: harness\.json\. Run `hk skills run [^`]*`\. /;
const BULLET = /^\s*[-*+]\s+/;

const unique = <T>(items: T[], key: (t: T) => string = String as (t: T) => string): T[] => {
  const seen = new Set<string>();
  return items.filter((i) => !seen.has(key(i)) && !!seen.add(key(i)));
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const unquote = (s: string) => s.trim().replace(/^(["'])(.*)\1$/, '$2');

function front(text: string): { frontmatter: string; body: string[]; fields: Record<string, string> } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  if (!m) return { frontmatter: '', body: text.split(/\r?\n/), fields: {} };
  const fields: Record<string, string> = {};
  let key = '';
  for (const line of m[1]!.split(/\r?\n/)) {
    const kv = /^([\w-]+):\s*(.*)$/.exec(line);
    if (kv) fields[(key = kv[1]!)] = unquote(kv[2]!.replace(/^[>|][+-]?$/, ''));
    else if (key && /^\s+\S/.test(line)) fields[key] = `${fields[key]} ${line.trim()}`.trim();
  }
  return { frontmatter: m[0].trimEnd(), body: text.slice(m[0].length).split(/\r?\n/), fields };
}

const stepName = (cmd: string) => cmd.split(/\s+/).filter((w, i) => i === 0 || (i === 1 && !w.startsWith('-'))).join(' ');

const ticks = (line: string) => [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]!).filter((t) => /[/*]/.test(t) && !/\s/.test(t));

/**
 * Reads a SKILL.md into harness data and the prose that stays. Pure: regex only.
 * @param text - The text of the SKILL.md.
 * @param fallbackName - The title to drop when the front matter has no name, for example the folder name.
 * @returns The name, description, globs, rules, steps, forbidden patterns, raw front matter and kept lines, each list without duplicates.
 */
export function parseSkill(text: string, fallbackName = ''): ParsedSkill {
  const { frontmatter, body, fields } = front(text);
  const name = fields.name ?? '';
  const description = fields.description ?? '';
  const skip = new Set([`# ${name || fallbackName}`, description].filter((l) => l !== '' && l !== '# '));
  const out = { steps: [] as string[], rules: [] as string[], globs: [] as string[], kept: [] as string[] };
  let fence: 'shell' | 'other' | null = null;
  for (const raw of body) {
    const line = raw.trimEnd();
    if (fence === null && (skip.has(line.trim()) || HARNESS_LINE.test(line.trim()))) continue;
    if (fence === null && FENCE.test(line)) {
      fence = SHELL.test(line.trim()) ? 'shell' : 'other';
      if (fence === 'other') out.kept.push(line);
    } else if (fence !== null && FENCE.test(line)) {
      if (fence === 'other') out.kept.push(line);
      fence = null;
    } else if (fence === 'shell') {
      const cmd = line.trim().replace(/^\$ /, '');
      if (cmd && !cmd.startsWith('#')) out.steps.push(cmd);
    } else if (fence === 'other') out.kept.push(line);
    else {
      const rule = line.replace(BULLET, '').trim();
      out.globs.push(...ticks(line));
      if (RULE.test(rule)) out.rules.push(rule);
      else out.kept.push(line);
    }
  }
  const rules = unique(out.rules);
  const forbid = rules.flatMap((r) => {
    const m = FORBID.exec(r);
    return m ? [{ pattern: escape(m[1]!), message: r }] : [];
  });
  const steps = unique(out.steps).map((cmd) => ({ name: stepName(cmd), cmd }));
  return { name, description, frontmatter, globs: unique([...ticks(description), ...out.globs]), rules, steps, forbid: unique(forbid, (f) => f.pattern), kept: out.kept };
}
