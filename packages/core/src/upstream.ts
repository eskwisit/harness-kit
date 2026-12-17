/** Where the authors of a library publish their own best practices. hk writes an Agent Skill that points the agent to them. */
export type Upstream = {
  title: string;
  when: string;
  llms?: string;
  docs?: string[];
  mcp?: { server: string; tool: string };
  context7?: string;
};
