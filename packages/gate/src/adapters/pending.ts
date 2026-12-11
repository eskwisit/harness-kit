import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = () => join(tmpdir(), 'hk-hook');
const file = (session: string, ext: string) => join(dir(), `${session.replace(/[^\w-]/g, '_')}.${ext}`);

/**
 * Keeps context text for the next hook event that can give context to the agent.
 * @param session - The session id.
 * @param text - The context text. An empty text is not kept.
 */
export function queue(session: string, text: string): void {
  if (!text) return;
  mkdirSync(dir(), { recursive: true, mode: 0o700 });
  appendFileSync(file(session, 'pending'), `${text}\n`);
}

/**
 * Gives the context text that is kept for a session and removes it.
 * @param session - The session id.
 * @returns The text, or an empty text.
 */
export function drain(session: string): string {
  const path = file(session, 'pending');
  if (!existsSync(path)) return '';
  const text = readFileSync(path, 'utf8').trim();
  rmSync(path, { force: true });
  return text;
}

/**
 * Tells if the user prompt of a session is new, and keeps it.
 * @param session - The session id.
 * @param prompt - The last user prompt.
 * @returns True when the prompt is not equal to the prompt that is kept.
 */
export function newPrompt(session: string, prompt: string): boolean {
  const path = file(session, 'prompt');
  if (existsSync(path) && readFileSync(path, 'utf8') === prompt) return false;
  mkdirSync(dir(), { recursive: true, mode: 0o700 });
  writeFileSync(path, prompt);
  return true;
}
