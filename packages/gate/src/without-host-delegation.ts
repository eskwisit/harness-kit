const HOST_LINES = [
  /[ \t]*Do the work yourself by default\.[ \t]*/g,
  /[ \t]*Delegate only bounded, independent tasks with a clear benefit over direct execution\.[ \t]*/g,
];

/**
 * Removes from the system prompt of the host the lines that tell the agent to do the work itself, so that the hk rules start the hk subagents.
 * @param prompt - The system prompt of the host.
 * @returns The system prompt without these lines.
 */
export function withoutHostDelegation(prompt: string): string {
  return HOST_LINES.reduce((text, line) => text.replace(line, ''), prompt);
}

/**
 * Gives the system prompt change of the pi extension for one request.
 * @param prompt - The system prompt of the host.
 * @param text - The text of hk to add at the end.
 * @param shared - True for a subagent that shares the session of its parent: its prompt stays as the host made it.
 * @returns The new system prompt, or undefined when it does not change.
 */
export function withPrompt(prompt: string | undefined, text: string, shared: boolean): { systemPrompt: string } | undefined {
  const base = shared || prompt === undefined ? prompt : withoutHostDelegation(prompt);
  if (!text && base === prompt) return undefined;
  return { systemPrompt: text ? `${base ?? ''}\n\n${text}` : (base ?? '') };
}
