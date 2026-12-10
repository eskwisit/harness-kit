import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { dependsOn } from '../depends-on.ts';
import type { Plugin } from '../plugin.ts';
import type { Role } from '../roles.ts';
import type { Rule } from '../rules.ts';

const TS = ['**/*.ts'];
const HTML = ['**/*.html'];
const SPEC = ['**/*.spec.ts'];
const UI = ['angular-ui', 'a11y', 'charts', 'state', 'migrator', 'reviewer'];

const rules: Rule[] = [
  { id: 'ng.standalone', text: 'Make each component standalone. Put its dependencies in imports.', globs: TS, roles: UI },
  { id: 'ng.onpush', text: 'Set changeDetection to ChangeDetectionStrategy.OnPush in each component.', globs: TS, roles: UI },
  { id: 'ng.signals', text: 'Use input(), input.required(), output(), model() and computed(). Do not use @Input or @Output.', globs: TS, roles: UI },
  { id: 'ng.bool-input', text: 'Use { transform: booleanAttribute } for a boolean input.', globs: TS, roles: UI },
  { id: 'ng.inject', text: 'Use inject(). Do not inject through constructor parameters.', globs: TS },
  { id: 'ng.readonly', text: 'Make a field readonly when you do not assign it again.', globs: TS },
  { id: 'ng.control-flow', text: 'Use @if, @for with track, and @switch. Do not use *ngIf or *ngFor.', globs: HTML },
  { id: 'ng.host', text: 'Use host metadata. Do not use @HostBinding or @HostListener.', globs: TS, roles: UI },
  { id: 'ng.dumb-ui', text: 'A ui component gets data from inputs only. It does not inject an API or a store.', globs: ['**/ui/**'] },
  { id: 'ng.public-api', text: 'Export the public API from index.ts with named exports. Use export type for types.', globs: ['**/index.ts'] },
  { id: 'test.place', text: 'Put each spec next to its file, with the same base name.', globs: SPEC },
  { id: 'test.name', text: "Name each test 'should <result that a user or caller can see>'.", globs: SPEC },
  { id: 'test.assert', text: 'Assert visible behavior: rendered text, outputs, store values and the API request payload.', globs: SPEC },
  { id: 'test.edge', text: 'Test the edge case that caused the change, not only the happy path.', globs: SPEC },
  { id: 'test.inputs', text: 'Set signal inputs with fixture.componentRef.setInput(name, value).', globs: SPEC },
];

const VIEW = ['**/*.ts', '**/*.html', '**/*.scss'];
const STATE = ['**/*-store.ts', '**/*-store.spec.ts', '**/with-*.ts', '**/with-*.spec.ts', '**/data-store/**'];
const DATA = ['**/*-api.ts', '**/*-api.spec.ts', '**/*-model.ts', '**/data-access/**'];

const roles: Role[] = [
  { id: 'angular-ui', does: 'components, templates, pages, features', write: VIEW, tier: 'mid', commands: ['format', 'style', 'lint', 'test', 'build'], lines: ['Use only the components of `designSystem` in the profile.', 'Update the spec of each component you change.'] },
  { id: 'state', does: 'signal stores, store features, rxjs flows', write: STATE, tier: 'mid', commands: ['lint', 'test'], lines: ['Update or add the store spec.'] },
  { id: 'data-access', does: 'API classes, DTOs, mappers', write: DATA, tier: 'mid', commands: ['lint', 'test'], lines: ['Assert the exact request in the spec.'] },
  { id: 'charts', does: 'chart components and chart data', write: ['**/charts/**', '**/*chart*'], tier: 'mid', commands: ['lint', 'test'], lines: ['Give each chart a text alternative.'] },
  { id: 'styles', does: 'SCSS, tokens, Tailwind classes', write: ['**/*.scss', '**/*.css', '**/*.html'], tier: 'small', commands: ['format', 'style', 'lint'], lines: ['Use tokens. Do not write raw colors or fonts.'] },
];

/** The Angular plugin. It plugs in when the repo has angular.json or depends on @angular/core. */
export const angular: Plugin = { id: 'angular', detect: (root) => existsSync(join(root, 'angular.json')) || dependsOn(root, '@angular/core'), rules, roles };
