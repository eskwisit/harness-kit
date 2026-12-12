/** The harness of one skill: the rules, steps and forbidden patterns that replace the prose of SKILL.md. */
export type SkillHarness = {
  name: string;
  description: string;
  globs: string[];
  rules: string[];
  steps: { name: string; cmd: string }[];
  forbid: { pattern: string; message: string }[];
};

/** The folders that hold skills, relative to the repo root. */
export const SKILL_DIRS = ['.claude/skills', '.agents/skills', '.pi/skills', 'skills'];

/** The name of the harness file beside each SKILL.md. */
export const HARNESS_FILE = 'harness.json';

/**
 * Gives the one line that a trimmed SKILL.md has for its harness.
 * @param name - The name of the skill to run.
 * @returns The line.
 */
export const harnessLine = (name = '<name>'): string =>
  `Harness: ${HARNESS_FILE}. Run \`hk skills run ${name}\`. \`hk context\` gives the rules. \`hk gate\` checks them.`;
