/** The part of a code file where a bypass marker can occur: a comment, a string, a call or an `any` type. */
export type MarkerSite = 'comment' | 'string' | 'call' | 'any';

/** One bypass marker: what it is, the pattern of a line and the part of a code file where it can occur. */
export type BypassMarker = { what: string; re: RegExp; site: MarkerSite; codeOnly?: boolean };

/** The extensions of the JavaScript and TypeScript files. */
export const CODE_FILE = /\.(c|m)?[jt]sx?$/;

/** The markers that skip a lint, a type check, a format, a coverage, a test or a git hook. */
export const BYPASS_MARKERS: BypassMarker[] = [
  { what: 'lint disable', re: /\b(eslint|stylelint|tslint)-disable/, site: 'comment' },
  { what: 'type check bypass', re: /@ts-(ignore|expect-error|nocheck)/, site: 'comment' },
  { what: 'format bypass', re: /prettier-ignore/, site: 'comment' },
  { what: 'coverage bypass', re: /\b(c8|v8|istanbul)\s+ignore/, site: 'comment' },
  { what: 'focused or skipped test', re: /\b(describe|it|test|context)\.(only|skip)\s*\(/, site: 'call' },
  { what: 'focused or skipped test', re: /\b(fit|fdescribe|xit|xdescribe|xtest)\s*\(/, site: 'call' },
  { what: 'hook bypass', re: /--no-verify\b|HUSKY=0|SKIP_HOOKS/, site: 'string' },
  { what: 'any type', re: /\bas\s+any\b|:\s*any\b|<any>/, site: 'any', codeOnly: true },
];
