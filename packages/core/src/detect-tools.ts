import { existsSync, globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The tools and the design system of a repo, found from its package.json files. */
export type Tools = { tools: string[]; designSystem: string[]; deps: Set<string> };

const TOOLS: [string, string[]][] = [
  ['Nx', ['nx']],
  ['Angular', ['@angular/core']],
  ['Angular SSR', ['@angular/ssr', '@nguniversal/']],
  ['Angular i18n', ['@angular/localize']],
  ['Analog', ['@analogjs/']],
  ['NgRx Signals', ['@ngrx/signals']],
  ['NgRx', ['@ngrx/store', '@ngrx/effects', '@ngrx/entity', '@ngrx/component-store']],
  ['NGXS', ['@ngxs/']],
  ['TanStack Query', ['@tanstack/angular-query-experimental', '@tanstack/react-query', '@tanstack/vue-query']],
  ['Transloco', ['@jsverse/transloco', '@ngneat/transloco']],
  ['ngx-translate', ['@ngx-translate/core']],
  ['Native Federation', ['@angular-architects/native-federation']],
  ['Module Federation', ['@angular-architects/module-federation', '@module-federation/', '@nx/module-federation']],
  ['RxJS', ['rxjs']],
  ['React', ['react']],
  ['Next.js', ['next']],
  ['Vue', ['vue']],
  ['Nuxt', ['nuxt']],
  ['Svelte', ['svelte']],
  ['NestJS', ['@nestjs/core']],
  ['Express', ['express']],
  ['TypeScript', ['typescript']],
  ['Vite', ['vite']],
  ['Webpack', ['webpack']],
  ['Angular build', ['@angular/build']],
  ['ng-packagr', ['ng-packagr']],
  ['Angular CDK', ['@angular/cdk']],
  ['ECharts', ['echarts', 'ngx-echarts']],
  ['date-fns', ['date-fns']],
  ['Tailwind CSS', ['tailwindcss']],
  ['PostCSS', ['postcss']],
  ['commitlint', ['@commitlint/cli']],
  ['Storybook', ['storybook', '@storybook/']],
  ['Vitest', ['vitest']],
  ['Jest', ['jest', 'jest-preset-angular']],
  ['Karma', ['karma']],
  ['Jasmine', ['jasmine-core']],
  ['Testing Library', ['@testing-library/']],
  ['Spectator', ['@ngneat/spectator']],
  ['ng-mocks', ['ng-mocks']],
  ['Playwright', ['@playwright/test']],
  ['Cypress', ['cypress']],
  ['angular-eslint', ['angular-eslint', '@angular-eslint/']],
  ['ESLint', ['eslint']],
  ['Biome', ['@biomejs/biome']],
  ['Prettier', ['prettier']],
  ['Stylelint', ['stylelint']],
];

const DESIGN_SYSTEMS = [
  '@angular/material', 'primeng', '@taiga-ui/core', '@spartan-ng/', 'ng-zorro-antd', '@ng-bootstrap/ng-bootstrap', 'ngx-bootstrap',
  '@ionic/angular', '@clr/angular', '@progress/kendo-angular-', '@siemens/ix-angular', '@mui/material', '@chakra-ui/react', 'antd', 'vuetify',
  'bootstrap', 'foundation-sites',
];

const matches = (dep: string, pattern: string) => (pattern.endsWith('/') || pattern.endsWith('-') ? dep.startsWith(pattern) : dep === pattern);

function readDeps(file: string): string[] {
  const pkg = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Record<string, string> | undefined>;
  return ['dependencies', 'devDependencies', 'peerDependencies'].flatMap((k) => Object.keys(pkg[k] ?? {}));
}

/**
 * Finds the tools of a repo from the dependencies of the root package.json and of the package.json files one level below apps, libs, packages and projects.
 * @param root - The repo root.
 * @returns The tool names, the design system packages and all the dependency names.
 */
export function detectTools(root: string): Tools {
  const files = existsSync(join(root, 'package.json')) ? ['package.json', ...globSync('{apps,libs,packages,projects}/*/package.json', { cwd: root })] : [];
  const deps = new Set(files.flatMap((f) => readDeps(join(root, f))));
  const has = (patterns: string[]) => [...deps].some((d) => patterns.some((p) => matches(d, p)));
  const designSystem = [...deps].filter((d) => DESIGN_SYSTEMS.some((p) => matches(d, p))).sort();
  return { tools: TOOLS.filter(([, patterns]) => has(patterns)).map(([name]) => name), designSystem, deps };
}
