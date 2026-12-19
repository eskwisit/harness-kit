import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { dependsOn } from '../depends-on.ts';
import type { Plugin } from '../plugin.ts';
import type { Upstream } from '../upstream.ts';
import type { Role } from '../roles.ts';
import type { Rule } from '../rules.ts';

const TS = ['**/*.ts'];
const HTML = ['**/*.html'];
const SPEC = ['**/*.spec.ts'];
const NG = '@angular/core';
const A11Y = ['ui', 'a11y', 'reviewer'];
const UI = ['ui', 'a11y', 'charts', 'state', 'migrator', 'reviewer'];

const rules: Rule[] = [
  { id: 'ng.standalone', text: 'Make each component standalone. Put its dependencies in imports.', globs: TS, roles: UI, pkg: NG, since: '14', until: '19' },
  { id: 'ng.standalone-default', text: 'Do not write standalone: true. Components are standalone by default.', globs: TS, roles: UI, pkg: NG, since: '19' },
  { id: 'ng.onpush', text: 'Set changeDetection to ChangeDetectionStrategy.OnPush in each component.', globs: TS, roles: UI },
  { id: 'ng.signals', text: 'Use input(), input.required(), output(), model() and computed(). Do not use @Input or @Output.', globs: TS, roles: UI, pkg: NG, since: '17.3' },
  { id: 'ng.bool-input', text: 'Use { transform: booleanAttribute } for a boolean input.', globs: TS, roles: UI, pkg: NG, since: '16.1' },
  { id: 'ng.inject', text: 'Use inject(). Do not inject through constructor parameters.', globs: TS, pkg: NG, since: '14' },
  { id: 'ng.readonly', text: 'Make a field readonly when you do not assign it again.', globs: TS },
  { id: 'ng.control-flow', text: 'Use @if, @for with track, and @switch. Do not use *ngIf or *ngFor.', globs: HTML, pkg: NG, since: '17' },
  { id: 'ng.zoneless', text: 'Use provideZonelessChangeDetection(). Do not add zone.js to new apps.', globs: ['**/app.config.ts', '**/main.ts'], pkg: NG, since: '20.2' },
  { id: 'ng.legacy-io', text: 'Use @Input and @Output with a typed EventEmitter.', globs: TS, roles: UI, pkg: NG, until: '17.3' },
  { id: 'ng.legacy-flow', text: 'Use *ngIf and *ngFor with trackBy.', globs: HTML, pkg: NG, until: '17' },
  { id: 'a11y.ng-aria', text: 'Use the @angular/aria headless directives for combobox, listbox, menu, tabs, tree, grid and toolbar. Do not write the ARIA by hand.', globs: [...TS, ...HTML], roles: A11Y, pkg: NG, since: '21' },
  { id: 'a11y.ng-cdk', text: 'Use @angular/cdk/a11y: FocusTrap, LiveAnnouncer, FocusMonitor and ListKeyManager.', globs: [...TS, ...HTML], roles: A11Y, pkg: NG, until: '21' },
  { id: 'ng.host', text: 'Use host metadata. Do not use @HostBinding or @HostListener.', globs: TS, roles: UI },
  { id: 'ng.dumb-ui', text: 'A ui component gets data from inputs only. It does not inject an API or a store.', globs: ['**/ui/**'] },
  { id: 'ng.public-api', text: 'Export the public API from index.ts with named exports. Use export type for types.', globs: ['**/index.ts'] },
  { id: 'test.place', text: 'Put each spec next to its file, with the same base name.', globs: SPEC },
  { id: 'test.name', text: "Name each test 'should <result that a user or caller can see>'.", globs: SPEC },
  { id: 'test.assert', text: 'Assert visible behavior: rendered text, outputs, store values and the API request payload.', globs: SPEC },
  { id: 'test.edge', text: 'Test the edge case that caused the change, not only the happy path.', globs: SPEC },
  { id: 'test.inputs', text: 'Set signal inputs with fixture.componentRef.setInput(name, value).', globs: SPEC, pkg: NG, since: '17.1' },
];

const STATE = ['**/*-store.ts', '**/*-store.spec.ts', '**/with-*.ts', '**/with-*.spec.ts', '**/data-store/**'];
const DATA = ['**/*-api.ts', '**/*-api.spec.ts', '**/*-model.ts', '**/data-access/**'];

const roles: Role[] = [
  { id: 'state', does: 'signal stores, store features, rxjs flows', write: STATE, tier: 'large', commands: ['lint', 'test'], lines: ['Update or add the store spec.'] },
  { id: 'data-access', does: 'API classes, DTOs, mappers', write: DATA, tier: 'large', commands: ['lint', 'test'], lines: ['Assert the exact request in the spec.'] },
  { id: 'charts', does: 'chart components and chart data', write: ['**/charts/**', '**/*chart*'], tier: 'mid', commands: ['lint', 'test'], lines: ['Give each chart a text alternative.'] },
  { id: 'styles', does: 'SCSS, tokens, Tailwind classes', write: ['**/*.scss', '**/*.css', '**/*.html'], tier: 'small', commands: ['format', 'style', 'lint'], lines: ['Use tokens. Do not write raw colors or fonts.'] },
];

const upstream: Upstream = { title: 'Angular', when: 'Upstream best practices for Angular. Use this skill before you write or review Angular code.', llms: 'https://angular.dev/llms.txt', docs: ['https://angular.dev/style-guide', 'https://angular.dev/best-practices'], mcp: { server: 'angular-cli', tool: 'get_best_practices' }, context7: '/angular/angular' };

/** The Angular plugin. It plugs in when the repo has angular.json or depends on @angular/core. */
export const angular: Plugin = { id: 'angular', detect: (root) => existsSync(join(root, 'angular.json')) || dependsOn(root, '@angular/core'), rules, roles, upstream };
