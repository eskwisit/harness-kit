import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const common = { bundle: true, platform: 'node', format: 'esm', target: 'node24', conditions: ['hk-source'], logLevel: 'warning' } as const;

rmSync(join(root, 'bundle'), { recursive: true, force: true });
await build({ ...common, entryPoints: [join(root, 'src/claude-hook.ts')], outfile: join(root, 'bundle/claude-hook.js') });
await build({ ...common, entryPoints: [join(root, 'src/pi-extension.ts')], outfile: join(root, 'bundle/pi-extension.js') });

const desktop = join(root, 'bundle/pi-desktop');
mkdirSync(join(desktop, 'extension'), { recursive: true });
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
const manifest = JSON.parse(readFileSync(join(root, 'pi-desktop/manifest.json'), 'utf8')) as Record<string, unknown>;
writeFileSync(join(desktop, 'manifest.json'), `${JSON.stringify({ ...manifest, version }, null, 2)}\n`);
cpSync(join(root, 'pi-desktop/main.js'), join(desktop, 'main.js'));
cpSync(join(root, 'bundle/pi-extension.js'), join(desktop, 'extension/mumble.js'));
