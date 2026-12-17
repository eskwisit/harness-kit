import type { Upstream } from './upstream.ts';

const MAX_DESCRIPTION = 1024;

/**
 * Makes the text of an Agent Skill that points the agent to the best practices of the library authors.
 * @param id - The id of the plugin. The skill name is `hk-<id>`.
 * @param u - The upstream sources of the plugin.
 * @returns The text of SKILL.md. The frontmatter has only name, description and metadata.
 */
export function upstreamSkill(id: string, u: Upstream): string {
  const steps = [
    ...(u.mcp ? [`call ${u.mcp.tool} of MCP server ${u.mcp.server}`] : []),
    ...(u.llms ? [`fetch ${u.llms}`] : []),
    ...(u.context7 ? [`query context7 library ${u.context7}`] : []),
    ...(u.docs ?? []).map((url) => `read ${url}`),
  ];
  const description = u.when.replace(/\s+/g, ' ').trim().slice(0, MAX_DESCRIPTION);
  return [
    '---',
    `name: hk-${id}`,
    `description: ${description}`,
    'metadata:',
    '  generator: hk',
    '---',
    '',
    `# ${u.title}`,
    '',
    'Use the first source that works. Load only the part that you need.',
    '',
    ...steps.map((s, i) => `${i + 1}. ${s}`),
    '',
    'The repo rules from `hk context` win over upstream advice.',
    '',
  ].join('\n');
}
