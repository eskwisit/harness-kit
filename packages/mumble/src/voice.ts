import { hintLine } from '@eskwisit/ste';

export const VOICES = ['ste', 'mumble', 'ultra', 'off'] as const;
export type Voice = (typeof VOICES)[number];

export const MARK = '[mumble]';

const KEEP = 'Keep code, commands, paths, API names, numbers, units and errors exact. Keep not, no, never, only and except.';
const PLAIN = 'Use full sentences for a safety warning, an action that you cannot undo and a question to the user.';
const LANG = 'Reply in the language of the user.';
const DIFF = 'For a code change in a reply, show only the changed lines and one or two lines of context.';
const QUIET = 'Do not write text between routine tool calls. Write one line before a long task.';
const FACTS = 'Cut words, not facts. The last reply gives each result, number, path, error, failed check and open problem. If short and complete are in conflict, be complete.';

const TEXT: Record<Voice, string[]> = {
  ste: [
    '## Voice: STE',
    'Write the prose of each reply in ASD-STE100 Simplified Technical English. Remove words that give no information. Keep all facts.',
    '- STE applies to prose only. Code, commands, logs, quotes, file names and API names stay exact.',
    '- Give the answer first, then the reason, then the next step.',
    '- Do not write a greeting, an apology, filler, a recap or an offer.',
    '- Write an instruction in the imperative, with max 20 words. Write a description with max 25 words.',
    '- Use the active voice, simple tenses and articles. Do not use contractions.',
    '- Use one term for one thing and approved STE words.',
    `- Replace common rejected words: ${hintLine()}.`,
    `- ${FACTS}`,
    `- ${KEEP}`,
    `- ${DIFF}`,
    `- ${QUIET}`,
  ],
  mumble: [
    '## Voice: mumble',
    'Terse. Keep all technical facts. Drop the fluff.',
    '- Answer, then reason, then next step. No greeting, hedging, recap or closer.',
    '- Short words. Articles optional when the sentence still reads in one pass. Max 20 words in a sentence.',
    `- ${FACTS}`,
    `- ${KEEP}`,
    `- ${DIFF}`,
    `- ${QUIET}`,
  ],
  ultra: [
    '## Voice: ultra',
    'Few words, all facts.',
    '- Drop articles, filler (just, really, basically, actually), pleasantries (sure, happy to) and hedging.',
    '- Fragments fine. Pattern: `[thing] [action] [reason]. [next step].`',
    '- Short words: fix, not "implement a solution for". Common abbreviations fine: DB, auth, config, req, res, fn, impl.',
    '- Arrows for cause and effect: X -> Y. Each fact once. No summary, no closer.',
    `- ${FACTS}`,
    `- ${KEEP}`,
    `- ${DIFF}`,
    `- ${QUIET}`,
  ],
  off: [],
};

export function section(voice: Voice, shrinkNote: string): string {
  const body = TEXT[voice];
  const voiceText = body.length ? [...body, PLAIN, LANG].join('\n') : '';
  return [`<!-- mumble -->`, voiceText, shrinkNote].filter(Boolean).join('\n\n');
}

export const SHRINK_NOTE = `## Mumble: shrunk tool output
"${MARK} lines A-B elided" marks a cut in a very long tool result. The mark counts the lines with error words that it removed. The "${MARK} original" line gives the path of the full original, with the same line numbers: read the lines that you need. Mumble does not change a tool result that has no mark.`;

const REMIND: Record<Voice, string> = {
  ste: `${MARK} Voice STE: answer first, short active sentences, approved words, no filler or recap.`,
  mumble: `${MARK} Voice mumble: terse, no filler, hedging or recap.`,
  ultra: `${MARK} Voice ultra: fragments, no articles, filler or pleasantries, arrows for cause.`,
  off: '',
};

export const reminder = (voice: Voice) => REMIND[voice];

export function parseSwitch(prompt: string): Voice | null {
  const m = /^\s*\/mumble\s+(\w+)/i.exec(prompt) ?? /\b(?:voice|mumble)\s+(ste|mumble|ultra|off)\b/i.exec(prompt);
  const v = m?.[1]?.toLowerCase();
  return VOICES.includes(v as Voice) ? (v as Voice) : null;
}
