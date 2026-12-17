import { dependsOn } from '../depends-on.ts';
import type { Plugin } from '../plugin.ts';
import type { Upstream } from '../upstream.ts';
import type { Rule } from '../rules.ts';

const GLOBS = ['**/*.css', '**/*.scss', '**/*.html', '**/*.ts'];
const ROLES = ['styles', 'angular-ui'];

const rule = (id: string, text: string, version: Partial<Rule> = {}): Rule => ({ id: `tw.${id}`, text, globs: GLOBS, roles: ROLES, ...version });

const rules: Rule[] = [
  rule('css-config', 'Configure Tailwind in CSS with @import "tailwindcss" and @theme. Do not add a tailwind.config.js.', { pkg: 'tailwindcss', since: '4' }),
  rule('js-config', 'Configure Tailwind in tailwind.config.js. Use @tailwind base, components and utilities.', { pkg: 'tailwindcss', until: '4' }),
  rule('tokens', 'Use theme tokens. Do not write arbitrary values like w-[13px] when a token exists.'),
  rule('static-names', 'Do not build class names from strings at run time. Tailwind finds only full class names in the source.'),
  rule('apply', 'Use @apply only in shared base styles, not in each component.'),
];

const upstream: Upstream = { title: 'Tailwind CSS', when: 'Upstream best practices for Tailwind CSS. Use this skill before you write or review Tailwind classes or config.', docs: ['https://tailwindcss.com/docs'] };

/** The Tailwind plugin. It plugs in when the repo depends on tailwindcss. */
export const tailwind: Plugin = { id: 'tailwind', detect: (root) => dependsOn(root, 'tailwindcss'), rules, upstream };
