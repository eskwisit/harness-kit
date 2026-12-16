#!/usr/bin/env node
import nodeModule from 'node:module';
import { fileURLToPath } from 'node:url';

nodeModule.enableCompileCache?.();

try {
  const { main } = await import('./main.ts');
  await main(fileURLToPath(import.meta.url));
} catch (e) {
  const { missingPackage, missingPackageMessage } = await import('./missing-package.ts');
  const pkg = missingPackage(e);
  process.stderr.write(`${pkg ? missingPackageMessage(pkg, process.cwd()) : e instanceof Error ? e.message : String(e)}\n`);
  process.exitCode = 1;
}
