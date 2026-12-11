import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { context, effortFor, type Profile, type Role } from '@eskwisit/core';
import { argv, type Host } from './host.ts';
import { launchWithFallback } from './fallback.ts';
import { candidates, cliModel } from './models.ts';
import { hkDir } from './store.ts';

/** Gives the reply of one voice of the debate: the role, its system prompt and the message. */
export type Speak = (role: Role, system: string, prompt: string) => Promise<string>;

const voice = (id: string, does: string, tier: Role['tier']): Role => ({ id, does, write: [], tier, commands: [], lines: [] });

/** The voices of the debate. Each one reads the code and argues from one side. */
export const VOICES: Role[] = [
  voice('user-advocate', 'speak for the users of the change: the value, the workflow and what they see', 'mid'),
  voice('architect', 'speak for the code: the fit with the current design, the simplest approach and the cost of the change', 'mid'),
  voice('skeptic', 'attack the idea: the risks, the edge cases, the reasons not to do it and cheaper approaches', 'mid'),
];

const JUDGE = voice('judge', 'write the requirements brief of a debate', 'large');

const JUDGE_SYSTEM = [
  'You write one requirements brief from a debate. You do not change files.',
  'Reply with markdown only, with these sections: # <title>, ## Goal, ## Approaches (each with its pros and cons), ## Choice, ## Risks, ## Acceptance criteria, ## Questions for the user.',
  'Put in the questions only what the code and the debate cannot answer. Write "None" when no question is open.',
].join('\n');

const system = (r: Role, round: string) => `You are the ${r.id} in a debate on one request. You ${r.does}. Read the code first. You do not change files. ${round}`;
const block = (title: string, replies: string[]) => VOICES.map((r, i) => `## ${title}: ${r.id}\n${replies[i]}`).join('\n\n');

/**
 * Makes the file name of a brief from the date and the first words of the request.
 * @param request - The request.
 * @param day - The date.
 * @returns The name, as `YYYY-MM-DD-<slug>.md`.
 */
export function briefName(request: string, day = new Date()): string {
  const slug = request.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).slice(0, 6).join('-') || 'brief';
  return `${day.toISOString().slice(0, 10)}-${slug}.md`;
}

/**
 * Runs a debate on a request and writes its requirements brief. Round 1: each voice gives its position. Round 2: each voice reads the other positions and corrects its own. Then a judge writes the brief.
 * @param profile - The repo profile.
 * @param request - The request.
 * @param speak - Gives the reply of one voice.
 * @returns The brief file in `.git/hk/briefs` and its text.
 */
export async function brief(profile: Profile, request: string, speak: Speak): Promise<{ file: string; text: string }> {
  const ask = `${request}\n\nContext:\n${context(profile, [])}`;
  const openings = await Promise.all(VOICES.map((r) => speak(r, system(r, 'Give your position in at most 200 words.'), ask)));
  const critique = `${ask}\n\n${block('Position', openings)}`;
  const second = await Promise.all(VOICES.map((r) => speak(r, system(r, 'Criticize the other positions, then keep, change or drop your own. Use at most 150 words.'), critique)));
  const text = await speak(JUDGE, JUDGE_SYSTEM, `${critique}\n\n${block('Second round', second)}`);
  const dir = join(hkDir(profile.root), 'briefs');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, briefName(request));
  writeFileSync(file, `${text.trim()}\n`);
  return { file, text };
}

/**
 * Makes the voices of a debate with headless agent CLI runs, with the read tools only.
 * @param profile - The repo profile.
 * @param host - The agent CLI.
 * @returns The speaker.
 */
export function cliSpeak(profile: Profile, host: Host): Speak {
  return async (role, sys, prompt) => {
    const command = (m: string | undefined) => argv(host, role, sys, prompt, m && cliModel(host, m), effortFor(role, profile));
    const res = await launchWithFallback(candidates(host, role, profile.models), command, profile.root, process.env, 15 * 60_000);
    if (res.code !== 0) throw new Error(`${role.id} failed: ${res.text.slice(0, 300)}`);
    return res.text;
  };
}
