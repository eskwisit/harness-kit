import { dependsOn } from '../depends-on.ts';
import type { Plugin } from '../plugin.ts';
import type { Rule } from '../rules.ts';

const rule = (id: string, text: string, pkg?: string): Rule => ({ id: `sass.${id}`, text, globs: ['**/*.scss'], roles: ['styles'], ...(pkg ? { pkg } : {}) });

const rules: Rule[] = [
  rule('modules', 'Use @use and @forward. Do not use @import.', 'sass'),
  rule('math-div', 'Use math.div from sass:math. Do not divide with /.', 'sass'),
  rule('color-adjust', 'Use color.adjust or color.scale from sass:color. Do not use darken or lighten.', 'sass'),
  rule('tokens', 'Use the design tokens through one @use of the token module.'),
];

/** The Sass plugin. It plugs in when the repo depends on sass. */
export const sass: Plugin = { id: 'sass', detect: (root) => dependsOn(root, 'sass'), rules };
