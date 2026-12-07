import { finding, type Check } from './types.ts';

const CODE = /\.(c|m)?[jt]sx?$/;

const MARKERS: [RegExp, string, RegExp?][] = [
  [/\b(eslint|stylelint|tslint)-disable/, 'lint disable'],
  [/@ts-(ignore|expect-error|nocheck)/, 'type check bypass'],
  [/prettier-ignore/, 'format bypass'],
  [/\b(c8|v8|istanbul)\s+ignore/, 'coverage bypass'],
  [/\b(describe|it|test|context)\.(only|skip)\s*\(/, 'focused or skipped test'],
  [/\b(fit|fdescribe|xit|xdescribe|xtest)\s*\(/, 'focused or skipped test'],
  [/--no-verify\b|HUSKY=0|SKIP_HOOKS/, 'hook bypass'],
  [/\bas\s+any\b|:\s*any\b|<any>/, 'any type', CODE],
];

export const bypass: Check = (input) =>
  [...input.snap.added].flatMap(([path, lines]) =>
    lines.flatMap(({ line, text }) =>
      MARKERS.filter(([re, , only]) => re.test(text) && (!only || only.test(path))).map(([, what]) =>
        finding('bypass', path, `${what} is not allowed`, line),
      ),
    ),
  );
