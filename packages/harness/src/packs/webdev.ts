import type { Rule } from '../rules.ts';

const TS = ['**/*.ts'];
const SPEC = ['**/*.spec.ts'];
const I18N = ['**/i18n/**'];
const SCSS = ['**/*.scss'];

export const webdev: Rule[] = [
  { id: 'wd.file-name', text: 'Name a file as the kebab-case of its main export: QuoteHeader -> quote-header.ts.', globs: TS },
  { id: 'wd.role-word', text: 'End a class name with its role: Store, Api, Service, Pipe, Directive, Dialog, Story. Other components have no role word.', globs: TS },
  { id: 'wd.role-pick', text: 'Component role: atelier demo -> Story. In a dialog -> Dialog. Domain route root -> domain name. Route target -> feature name. Else no role word.', globs: TS, roles: ['angular-ui'] },
  { id: 'wd.legacy', text: 'Name a replaced feature with legacy before the role: quote-legacy.ts, QuoteLegacy. Mark it @deprecated.', globs: TS },
  { id: 'wd.zoneless', text: 'The apps run without zone.js. Keep template state in signals, inputs or the async pipe.', globs: TS, roles: ['angular-ui', 'state'] },
  { id: 'wd.libraries', text: 'Code that knows about orders, quotes or positions goes in packages, not in libraries.', globs: ['libraries/**'] },
  { id: 'wd.shared', text: 'Move code to packages/shared only when a second domain needs it.', globs: ['packages/**'] },
  { id: 'wd.domain', text: 'A domain does not import another domain. Apps do not import @eskwisit/shared.', globs: ['packages/**', 'apps/**'] },
  { id: 'wd.feature', text: 'A feature does not import the internals of another feature. Move shared code to the domain ui or data-store.', globs: ['packages/*/features/**'] },
  { id: 'wd.util', text: 'Put one function in each file: utils/<function>.ts.', globs: ['libraries/util/**'] },
  { id: 'wd.api', text: 'Name an API class <Resource>Api in <resource>-api.ts. Extend HttpApi. Put DTOs in <resource>-model.ts.', globs: ['**/data-access/**', '**/data-vendors/**', '**/*-api.ts'] },
  { id: 'wd.headers', text: 'Build request headers with createHeaders and withPagination, withPredicate, withSort from @eskwisit/data-access/util.', globs: ['**/data-access/**', '**/*-api.ts', '**/*-store.ts'] },
  { id: 'wd.store', text: 'Use signalStore from @ngrx/signals. Put each store feature in with-<feature>.ts.', globs: ['**/*-store.ts', '**/with-*.ts', '**/data-store/**'] },
  { id: 'wd.store-scope', text: 'Feature state stays in the feature store. State of several features goes to <domain>/data-store, of several domains to @eskwisit/data-store.', roles: ['state'] },
  { id: 'wd.rx', text: 'Use rxMethod for imperative streams. Use rxResource for data that comes from other signals.', globs: ['**/*-store.ts', '**/with-*.ts'] },
  { id: 'wd.root-store', text: 'Read the view mode and the platform from RootStore in @eskwisit/data-store/root.', globs: TS, roles: ['angular-ui', 'state'] },
  { id: 'wd.i18n-place', text: 'Put strings in src/i18n/en.ts next to the index.ts of the entry point that shows them.', globs: I18N, roles: ['i18n', 'angular-ui'] },
  { id: 'wd.i18n-key', text: 'Use one top-level key in each i18n file, named after the entry point and unique in the repo.', globs: I18N },
  { id: 'wd.i18n-nest', text: 'Nest keys: { button: { back: "Back" } }. Do not use dotted keys.', globs: I18N },
  { id: 'wd.i18n-types', text: 'Only en.d.ts declares keys. Other languages go in fr.ts and de.ts.', globs: I18N },
  { id: 'wd.i18n-wire', text: 'The component that shows strings: first line /// <reference path> to en.d.ts, and provideTranslations(en).', globs: TS, roles: ['i18n', 'angular-ui'] },
  { id: 'wd.i18n-ui', text: 'A ui component gets its labels as inputs. It does not translate.', globs: ['**/ui/**'] },
  { id: 'wd.bem', text: 'Use BEM: block__element--modifier, one element level only.', globs: SCSS },
  { id: 'wd.tailwind', text: 'Use Tailwind classes for layout and spacing in templates. Use BEM in SCSS for states, theming and pseudo elements.', globs: ['**/*.html', '**/*.scss'] },
  { id: 'wd.tokens', text: 'Use tokens --fg-*, --bg-*, --app-font-*. Do not write a raw color or font.', globs: SCSS },
  { id: 'wd.responsive', text: 'Put mobile and tablet styles in *-mobile.scss and *-tablet.scss with @include mix.mobile or mix.tablet.', globs: SCSS },
  { id: 'wd.breakpoints', text: 'Tailwind breakpoints: max-sm: mobile, sm:max-md: tablet, md:max-lg: laptop.', globs: ['**/*.html'] },
  { id: 'wd.theme', text: 'A themable component has a _theme.scss with $defaults and a theme mixin.', globs: SCSS },
  { id: 'wd.story', text: 'Add a <name>-story.ts demo next to each new ui component. Register it in the atelier definitions.', globs: ['libraries/ui/**', 'packages/*/ui/**'], roles: ['angular-ui'] },
  { id: 'wd.charts', text: 'Use echarts through @eskwisit/ui/charts. Do not import echarts in a feature.', roles: ['charts'] },
  { id: 'wd.deps', text: 'Add a dependency version to the catalog in pnpm-workspace.yaml. Use catalog: in package.json and peerDependencies.', globs: ['**/package.json', 'pnpm-workspace.yaml'] },
  { id: 'wd.entry', text: 'A new entry point needs ng-package.json, src/index.ts and a ./ path in tsconfig.base.json.', roles: ['angular-ui', 'migrator'] },
  { id: 'wd.no-baseurl', text: 'Do not set baseUrl in tsconfig. TS5090 means a non-relative path to fix.', globs: ['**/tsconfig*.json'] },
  { id: 'wd.mocks', text: 'Put mocks and fixtures in testing/*, never in a spec. Keep testing-mocks free of workspace imports.', globs: SPEC },
  { id: 'wd.test-wait', text: 'Use fixture.autoDetectChanges() and await fixture.whenStable(). Use vi.useFakeTimers and vi.runAllTimersAsync for timers.', globs: SPEC },
  { id: 'wd.vi-mock', text: 'vi.mock works only for npm packages. Replace a local module with TestBed providers.', globs: SPEC },
  { id: 'wd.defer', text: 'A component with @defer: await compileComponents(). Stub the deferred child through providers.', globs: SPEC },
];
