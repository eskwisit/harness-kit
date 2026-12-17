const DIRS = ['.claude/skills/', '.agents/skills/', '.pi/skills/', 'skills/', '.agents/notes/', '.claude/agents/', '.agents/agents/'];

/**
 * Tells if an LLM reads a markdown file: skills, notes, subagent files, AGENTS.md and CLAUDE.md.
 * @param path - The path of the file, relative to the repo root.
 * @returns true when the file is markdown that an LLM reads.
 */
export function llmMarkdown(path: string): boolean {
  const p = path.replaceAll('\\', '/');
  const segments = p.split('/');
  const name = segments[segments.length - 1]!;
  if (segments.includes('SKILL.md') || name === 'AGENTS.md' || name === 'CLAUDE.md') return true;
  if (!name.endsWith('.md')) return false;
  const dir = `/${p}`;
  return DIRS.some((d) => dir.includes(`/${d}`));
}
