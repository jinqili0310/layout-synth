/**
 * `virtual:page-runtime`: src/export/runtime.ts bundled into one script (`RUNTIME`), so a downloaded page can
 * lay itself out at any window width with the solver's own geometry and line breaking.
 */
import { build } from 'rolldown';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const ID = 'virtual:page-runtime';
const RESOLVED = `\0${ID}`;
const ENTRY = fileURLToPath(new URL('./src/export/runtime.ts', import.meta.url));

export function pageRuntime(): Plugin {
  return {
    name: 'page-runtime',
    resolveId: (source) => (source === ID ? RESOLVED : undefined),
    async load(id) {
      if (id !== RESOLVED) return undefined;
      const bundle = await build({ input: ENTRY, write: false, platform: 'browser', logLevel: 'warn', output: { format: 'iife', minify: true } });
      const chunk = bundle.output[0];
      for (const file of chunk.moduleIds) if (!file.startsWith('\0')) this.addWatchFile(file);
      return `export const RUNTIME = ${JSON.stringify(chunk.code)};`;
    },
  };
}
