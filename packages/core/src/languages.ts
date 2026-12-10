import type { Profile } from './profile.ts';
import type { Rule } from './rules.ts';

/** The conventions of one language: the files, the doc comment and the bypass markers to forbid. */
export type Language = { id: string; name: string; doc: string; globs: string[]; docRule: string; bypass: string };

const NODE_WORKSPACES = ['nx', 'angular-cli', 'node'];
const has = (p: Profile, tool: string) => (p.tools ?? []).includes(tool);

const LANGUAGES: (Language & { found: (p: Profile) => boolean })[] = [
  {
    id: 'ts', name: 'TypeScript and JavaScript', doc: 'JSDoc', globs: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'],
    found: (p) => NODE_WORKSPACES.includes(p.workspace) || has(p, 'TypeScript'),
    docRule: 'Write one JSDoc on each exported declaration and public method: a summary of what it does, @param and @returns.',
    bypass: 'Do not add eslint-disable, @ts-ignore, @ts-expect-error, .only or .skip.',
  },
  {
    id: 'python', name: 'Python', doc: 'docstring', globs: ['**/*.py'], found: (p) => has(p, 'Python'),
    docRule: 'Write one docstring on each public module, class and function: a summary of what it does, Args and Returns.',
    bypass: 'Do not add # noqa, # type: ignore, # pragma: no cover or pytest skip marks.',
  },
  {
    id: 'go', name: 'Go', doc: 'Go doc comment', globs: ['**/*.go'], found: (p) => has(p, 'Go'),
    docRule: 'Write one doc comment on each exported name. Start the comment with the name.',
    bypass: 'Do not add //nolint or t.Skip.',
  },
  {
    id: 'rust', name: 'Rust', doc: 'rustdoc', globs: ['**/*.rs'], found: (p) => has(p, 'Rust'),
    docRule: 'Write one /// doc comment on each pub item: a summary of what it does, then # Errors and # Panics when they apply.',
    bypass: 'Do not add #[allow(...)], #[ignore] or unsafe blocks without need.',
  },
  {
    id: 'jvm', name: 'Java and Kotlin', doc: 'Javadoc or KDoc', globs: ['**/*.{java,kt,kts}'],
    found: (p) => has(p, 'Maven') || has(p, 'Gradle'),
    docRule: 'Write one Javadoc or KDoc on each public class and method: a summary of what it does, @param and @return.',
    bypass: 'Do not add @SuppressWarnings, @Disabled or @Ignore.',
  },
  {
    id: 'dotnet', name: 'C#', doc: 'XML doc comment', globs: ['**/*.cs'], found: (p) => has(p, '.NET'),
    docRule: 'Write one /// XML doc comment on each public type and member: <summary>, <param> and <returns>.',
    bypass: 'Do not add #pragma warning disable, [SuppressMessage] or Skip =.',
  },
  {
    id: 'ruby', name: 'Ruby', doc: 'YARD', globs: ['**/*.rb'], found: (p) => has(p, 'Ruby'),
    docRule: 'Write one YARD comment on each public class and method: a summary of what it does, @param and @return.',
    bypass: 'Do not add # rubocop:disable or skip.',
  },
  {
    id: 'php', name: 'PHP', doc: 'PHPDoc', globs: ['**/*.php'], found: (p) => has(p, 'PHP'),
    docRule: 'Write one PHPDoc on each public class and method: a summary of what it does, @param and @return.',
    bypass: 'Do not add @phpstan-ignore, @codeCoverageIgnore or markTestSkipped.',
  },
  {
    id: 'cpp', name: 'C and C++', doc: 'Doxygen', globs: ['**/*.{c,cc,cpp,cxx,h,hh,hpp,hxx}'], found: (p) => has(p, 'C++'),
    docRule: 'Write one /// Doxygen comment on each public declaration in a header: a summary of what it does, @param and @return.',
    bypass: 'Do not add // NOLINT, #pragma GCC diagnostic ignored or GTEST_SKIP.',
  },
];

const GENERIC: Rule[] = [
  { id: 'lang.doc', text: 'Write one doc comment on each public declaration, in the doc style of the language.' },
  { id: 'lang.bypass', text: 'Do not add a lint, type check or test bypass.' },
];

/**
 * Finds the languages of a repo from its workspace and its tools.
 * @param profile - The repo profile.
 * @returns The languages found, in table sequence.
 */
export function languages(profile: Profile): Language[] {
  return LANGUAGES.filter((l) => l.found(profile)).map(({ found: _found, ...l }) => l);
}

/**
 * Gives the doc and bypass rules of the languages of a repo. Each rule applies only to the files of its language.
 * @param profile - The repo profile.
 * @returns Two rules for each language found, or two generic rules when no language is found.
 */
export function languageRules(profile: Profile): Rule[] {
  const found = languages(profile);
  if (!found.length) return GENERIC;
  return found.flatMap((l) => [
    { id: `${l.id}.doc`, text: `${l.docRule} Do not tell why you changed it.`, globs: l.globs },
    { id: `${l.id}.bypass`, text: l.bypass, globs: l.globs },
  ]);
}

/**
 * Names the doc comment style of each language of a repo, for one line of AGENTS.md.
 * @param profile - The repo profile.
 * @returns For example "JSDoc in TypeScript and JavaScript, rustdoc in Rust", or "the doc style of the language".
 */
export function docStyles(profile: Profile): string {
  const found = languages(profile);
  return found.length ? found.map((l) => `${l.doc} in ${l.name}`).join(', ') : 'the doc style of the language';
}
