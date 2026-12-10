import { globSync } from 'node:fs';
import { detectTools } from '../detect-tools.ts';
import type { Plugin } from '../plugin.ts';

type UiTool = { name: string; deps: string[]; configs: string; text: string };

const TOOLS: UiTool[] = [
  { name: 'Tailwind CSS', deps: ['tailwindcss'], configs: 'tailwind.config.*', text: 'Use the theme values. Do not use arbitrary values. In Tailwind 4, the theme is in the CSS file with @import "tailwindcss".' },
  { name: 'PostCSS', deps: ['postcss'], configs: '{postcss.config.*,.postcssrc*}', text: 'Do not add a PostCSS plugin. Use the plugins of the config.' },
  { name: 'Stylelint', deps: ['stylelint'], configs: '{stylelint.config.*,.stylelintrc*}', text: 'Keep the rules of the config. Run the style command.' },
  { name: 'Angular Material', deps: ['@angular/material'], configs: '**/_theme*.scss', text: 'Use the --mat-sys-* tokens and the mat.theme mixin. Do not change the .mat-mdc-* classes.' },
  { name: 'PrimeNG', deps: ['primeng'], configs: '**/*preset*.ts', text: 'Use the tokens of the PrimeNG theme. Do not change the .p-* classes.' },
  { name: 'Bootstrap', deps: ['bootstrap', '@ng-bootstrap/ng-bootstrap', 'ngx-bootstrap'], configs: '**/_variables*.scss', text: 'Use the utility classes and the Sass values of Bootstrap. Do not write new CSS for spacing or a grid.' },
  { name: 'Foundation', deps: ['foundation-sites'], configs: '**/_settings*.scss', text: 'Use the XY grid and the values of _settings.scss.' },
  { name: 'Angular CDK', deps: ['@angular/cdk'], configs: '', text: 'Use the CDK overlay, a11y, drag-drop and virtual scroll before you write your own.' },
  { name: 'ECharts', deps: ['echarts', 'ngx-echarts'], configs: '', text: 'Set the chart options in the TypeScript. Give each chart a text alternative.' },
  { name: 'Storybook', deps: ['storybook'], configs: '.storybook/main.*', text: 'Add or update the story of each component that you change.' },
];

const IGNORE = ['**/node_modules/**', '**/dist/**', '**/.nx/**'];

function found(root: string): UiTool[] {
  const deps = detectTools(root).deps;
  return TOOLS.filter((t) => t.deps.some((d) => deps.has(d)));
}

function line(root: string, t: UiTool): string {
  const files = t.configs ? globSync(t.configs, { cwd: root, exclude: IGNORE }).slice(0, 3) : [];
  return `ui ${t.name}${files.length ? ` (config: ${files.join(', ')})` : ''}: ${t.text}`;
}

/** The UI plugin. It plugs in when the repo uses a UI tool. Its context gives the config files and the rules of each UI tool. */
export const ui: Plugin = {
  id: 'ui',
  detect: (root) => found(root).length > 0,
  context: (root) => found(root).map((t) => line(root, t)),
};
