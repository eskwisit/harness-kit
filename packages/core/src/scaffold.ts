import { detect, PROFILE_SCHEMA } from './profile.ts';

/**
 * Writes the text of a new harness.json: the schema link, the detected commands and the guide values of models and thinking.
 * The other values come from the detected defaults when hk reads the profile.
 * @param root - The repo root.
 * @returns The JSON text, with 2-space indents and a line end.
 */
export function scaffold(root: string): string {
  const start = { $schema: PROFILE_SCHEMA, commands: detect(root).commands, models: { large: ['opus'] }, thinking: { max: 'medium' } };
  return `${JSON.stringify(start, null, 2)}\n`;
}
