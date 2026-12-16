import type { Plugin } from './plugin.ts';
import { a11y } from './plugins/a11y.ts';
import { angular } from './plugins/angular.ts';
import { conventions } from './plugins/conventions.ts';
import { echarts } from './plugins/echarts.ts';
import { ngrx } from './plugins/ngrx.ts';
import { nx } from './plugins/nx.ts';
import { sass } from './plugins/sass.ts';
import { tailwind } from './plugins/tailwind.ts';
import { ui } from './plugins/ui.ts';

/** The plugins that come with hk, by id. A plugin with `detect` plugs in when the repo uses its stack. */
export const BUILTIN_PLUGINS: Record<string, Plugin> = Object.fromEntries([angular, a11y, conventions, nx, ui, tailwind, ngrx, sass, echarts].map((p) => [p.id, p]));
