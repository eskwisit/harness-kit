import type { Rule } from '../rules.ts';

const TS = ['**/*.ts'];
const HTML = ['**/*.html'];
const SPEC = ['**/*.spec.ts'];
const UI = ['angular-ui', 'a11y', 'charts', 'state', 'migrator', 'reviewer'];

export const angular: Rule[] = [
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
  { id: 'i18n.parity', text: 'Add each key to all language files, with the same structure.', roles: ['i18n'] },
];
