import { dependsOn } from '../depends-on.ts';
import type { Plugin } from '../plugin.ts';
import type { Upstream } from '../upstream.ts';
import type { Rule } from '../rules.ts';

const rule = (id: string, text: string, version: Partial<Rule> = {}): Rule => ({ id: `echarts.${id}`, text, globs: ['**/*.ts', '**/*.html'], roles: ['charts', 'a11y'], ...version });

const rules: Rule[] = [
  rule('tree-shake', 'Import from echarts/core and register only the charts and components you use with use().', { pkg: 'echarts', since: '5' }),
  rule('aria', 'Set aria: { enabled: true } in the chart options.', { pkg: 'echarts', since: '5' }),
  rule('dispose', 'Dispose of each chart instance when its host is destroyed.'),
  rule('resize', 'Resize the chart when its container size changes.'),
  rule('ngx-directive', 'Use the standalone NgxEchartsDirective and provideEchartsCore({ echarts }).', { pkg: 'ngx-echarts', since: '17' }),
  rule('ngx-bind', 'Bind [options] for the first render and [merge] for updates.', { pkg: 'ngx-echarts', since: '17' }),
];

const upstream: Upstream = { title: 'Apache ECharts', when: 'Upstream best practices for Apache ECharts. Use this skill before you write or review chart options or chart code.', docs: ['https://echarts.apache.org/handbook/en/get-started/'] };

/** The ECharts plugin. It plugs in when the repo depends on echarts or ngx-echarts. */
export const echarts: Plugin = { id: 'echarts', detect: (root) => dependsOn(root, 'echarts') || dependsOn(root, 'ngx-echarts'), rules, upstream };
