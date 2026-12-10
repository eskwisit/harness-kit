import type { Plugin } from '../plugin.ts';
import type { Rule } from '../rules.ts';

const TS = ['**/*.ts'];
const SPEC = ['**/*.spec.ts'];
const SCSS = ['**/*.scss'];

const rules: Rule[] = [
  { id: 'cv.file-name', text: 'Name a file as the kebab-case of its main export: UserCard -> user-card.ts.', globs: TS },
  { id: 'cv.role-word', text: 'End a class name with its role: Store, Api, Service, Pipe, Directive, Dialog, Story. Other components have no role word.', globs: TS },
  { id: 'cv.role-pick', text: 'Component role: component gallery demo -> Story. In a dialog -> Dialog. Domain route root -> domain name. Route target -> feature name. Else no role word.', globs: TS, roles: ['angular-ui'] },
  { id: 'cv.legacy', text: 'Name a replaced feature with legacy before the role: card-legacy.ts, CardLegacy. Mark it @deprecated.', globs: TS },
  { id: 'cv.zoneless', text: 'The apps run without zone.js. Keep template state in signals, inputs or the async pipe.', globs: TS, roles: ['angular-ui', 'state'] },
  { id: 'cv.libraries', text: 'Code that knows about a business domain goes in packages, not in libraries.', globs: ['libraries/**'] },
  { id: 'cv.shared', text: 'Move code to packages/shared only when a second domain needs it.', globs: ['packages/**'] },
  { id: 'cv.domain', text: 'A domain does not import another domain. Apps do not import packages/shared.', globs: ['packages/**', 'apps/**'] },
  { id: 'cv.feature', text: 'A feature does not import the internals of another feature. Move shared code to the domain ui or data-store.', globs: ['packages/*/features/**'] },
  { id: 'cv.util', text: 'Put one function in each file: utils/<function>.ts.', globs: ['libraries/util/**'] },
  { id: 'cv.api', text: 'Name an API class <Resource>Api in <resource>-api.ts. Extend HttpApi. Put DTOs in <resource>-model.ts.', globs: ['**/data-access/**', '**/data-vendors/**', '**/*-api.ts'] },
  { id: 'cv.headers', text: 'Build request headers with createHeaders and withPagination, withPredicate, withSort from the data-access util library.', globs: ['**/data-access/**', '**/*-api.ts', '**/*-store.ts'] },
  { id: 'cv.store', text: 'Use signalStore from @ngrx/signals. Put each store feature in with-<feature>.ts.', globs: ['**/*-store.ts', '**/with-*.ts', '**/data-store/**'] },
  { id: 'cv.store-scope', text: 'Feature state stays in the feature store. State of several features goes to <domain>/data-store, of several domains to the root data-store.', roles: ['state'] },
  { id: 'cv.rx', text: 'Use rxMethod for imperative streams. Use rxResource for data that comes from other signals.', globs: ['**/*-store.ts', '**/with-*.ts'] },
  { id: 'cv.root-store', text: 'Read the view mode and the platform from the RootStore of the root data-store.', globs: TS, roles: ['angular-ui', 'state'] },
  { id: 'cv.bem', text: 'Use BEM: block__element--modifier, one element level only.', globs: SCSS },
  { id: 'cv.tailwind', text: 'Use Tailwind classes for layout and spacing in templates. Use BEM in SCSS for states, theming and pseudo elements.', globs: ['**/*.html', '**/*.scss'] },
  { id: 'cv.tokens', text: 'Use tokens --fg-*, --bg-*, --font-*. Do not write a raw color or font.', globs: SCSS },
  { id: 'cv.responsive', text: 'Put mobile and tablet styles in *-mobile.scss and *-tablet.scss with @include mix.mobile or mix.tablet.', globs: SCSS },
  { id: 'cv.breakpoints', text: 'Tailwind breakpoints: max-sm: mobile, sm:max-md: tablet, md:max-lg: laptop.', globs: ['**/*.html'] },
  { id: 'cv.theme', text: 'A themable component has a _theme.scss with $defaults and a theme mixin.', globs: SCSS },
  { id: 'cv.story', text: 'Add a <name>-story.ts demo next to each new ui component. Register it in the component gallery.', globs: ['libraries/ui/**', 'packages/*/ui/**'], roles: ['angular-ui'] },
  { id: 'cv.charts', text: 'Use echarts through the ui charts library. Do not import echarts in a feature.', roles: ['charts'] },
  { id: 'cv.deps', text: 'Add a dependency version to the catalog in pnpm-workspace.yaml. Use catalog: in package.json and peerDependencies.', globs: ['**/package.json', 'pnpm-workspace.yaml'] },
  { id: 'cv.entry', text: 'A new entry point needs ng-package.json, src/index.ts and a ./ path in tsconfig.base.json.', roles: ['angular-ui', 'migrator'] },
  { id: 'cv.no-baseurl', text: 'Do not set baseUrl in tsconfig. TS5090 means a non-relative path to fix.', globs: ['**/tsconfig*.json'] },
  { id: 'cv.mocks', text: 'Put mocks and fixtures in testing/*, never in a spec. Keep testing-mocks free of workspace imports.', globs: SPEC },
  { id: 'cv.test-wait', text: 'Use fixture.autoDetectChanges() and await fixture.whenStable(). Use vi.useFakeTimers and vi.runAllTimersAsync for timers.', globs: SPEC },
  { id: 'cv.vi-mock', text: 'vi.mock works only for npm packages. Replace a local module with TestBed providers.', globs: SPEC },
  { id: 'cv.defer', text: 'A component with @defer: await compileComponents(). Stub the deferred child through providers.', globs: SPEC },
];

/** The workspace conventions plugin. It has no detection: add it to the plugins of a repo that follows it. */
export const conventions: Plugin = { id: 'conventions', rules };
