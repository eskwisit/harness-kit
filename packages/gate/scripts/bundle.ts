import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const desktop = join(root, 'bundle/pi-desktop');

rmSync(join(root, 'bundle'), { recursive: true, force: true });
await build({ bundle: true, platform: 'node', format: 'esm', target: 'node24', logLevel: 'warning', entryPoints: [join(root, 'src/pi-extension.ts')], outfile: join(root, 'bundle/pi-extension.js') });

mkdirSync(join(desktop, 'extension'), { recursive: true });
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
const manifest = JSON.parse(readFileSync(join(root, 'pi-desktop/manifest.json'), 'utf8')) as Record<string, unknown>;
writeFileSync(join(desktop, 'manifest.json'), `${JSON.stringify({ ...manifest, version }, null, 2)}\n`);
cpSync(join(root, 'pi-desktop/main.js'), join(desktop, 'main.js'));
cpSync(join(root, 'bundle/pi-extension.js'), join(desktop, 'extension/hk.js'));
