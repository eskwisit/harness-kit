import { matchesGlob } from 'node:path';
import ts from 'typescript';
import { checkSentence, sentences, SOFTWARE_TERMS } from '@eskwisit/ste';
import { steLexicon } from './ste.ts';
import { publicApi, type Doc } from './jsdoc.ts';
import { finding, live, type Check, type Finding } from './types.ts';

const SKIP = /(\.spec|\.test|\.d|\.cy|\.config|\.stories|-story)\.ts$|\/i18n\//;
const HISTORY = /\b(added|changed|now|previously|no longer|used to|because we|fix(ed)? for|workaround|hack|todo|fixme|ticket)\b|#\d+|\b[A-Z]{2,}-\d+\b/i;
const TAGS = new Set(['param', 'returns', 'throws', 'example', 'deprecated', 'see', 'typeParam', 'remarks', 'defaultValue']);

export const docs: Check = (input) => {
  const globs = (input.profile as { docs?: { globs: string[] } }).docs?.globs ?? ['**/*.ts'];
  return live(input)
    .filter(({ path }) => path.endsWith('.ts') && !SKIP.test(path) && globs.some((g) => matchesGlob(path, g)))
    .flatMap(({ path, status }) => {
      const touched = new Set((input.snap.added.get(path) ?? []).map((a) => a.line));
      const source = ts.createSourceFile(path, input.read(path), ts.ScriptTarget.Latest, true);
      const terms = new Set([...SOFTWARE_TERMS, ...input.profile.ste.terms]);
      return publicApi(source)
        .filter((d) => status === 'A' || changed(source, d, touched))
        .flatMap((d) => review(path, d, terms, steLexicon()));
    });
};

function changed(source: ts.SourceFile, d: Doc, touched: Set<number>): boolean {
  const start = source.getLineAndCharacterOfPosition(d.node.getFullStart()).line + 1;
  const end = source.getLineAndCharacterOfPosition(d.node.getEnd()).line + 1;
  return [...touched].some((l) => l >= start && l <= end);
}

function review(path: string, d: Doc, terms: Set<string>, lex: ReturnType<typeof steLexicon>): Finding[] {
  const at = (m: string) => finding('docs', path, `${d.name}: ${m}`, d.line);
  if (!d.jsdoc) return [at('add a JSDoc: one summary sentence, then @param and @returns')];
  const summary = ts.getTextOfJSDocComment(d.jsdoc.comment)?.trim() ?? '';
  const tags = d.jsdoc.tags ?? [];
  const out: Finding[] = [];
  if (summary.split(/\s+/).filter(Boolean).length < 3) out.push(at('write a summary of 3 words or more: what it does, not its name'));
  if (HISTORY.test(summary)) out.push(at('describe what it does, not the change history or a ticket'));
  for (const s of sentences(summary)) for (const i of checkSentence(s, { lexicon: lex, terms })) out.push(at(i.message));
  const params = tags.filter((t) => ts.isJSDocParameterTag(t)) as ts.JSDocParameterTag[];
  for (const p of d.params.filter((n) => !params.some((t) => t.name.getText() === n))) out.push(at(`add @param ${p}`));
  for (const t of params.filter((t) => !ts.getTextOfJSDocComment(t.comment)?.replace(/^-\s*/, '').trim())) out.push(at(`describe @param ${t.name.getText()}`));
  for (const t of params.filter((t) => t.typeExpression)) out.push(at(`remove the {type} from @param ${t.name.getText()}: TypeScript gives it`));
  if (d.returns && !tags.some((t) => t.tagName.text === 'returns' && ts.getTextOfJSDocComment(t.comment)?.trim())) out.push(at('add @returns with a description'));
  for (const t of tags.filter((t) => !TAGS.has(t.tagName.text))) out.push(at(`tag @${t.tagName.text} is not allowed: use ${[...TAGS].join(', ')}`));
  return out;
}
