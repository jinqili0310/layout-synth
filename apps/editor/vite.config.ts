import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
import { pageRuntime } from './runtimePlugin.ts';
import { watchWorkspace } from './watchPlugin.ts';

// The solver and verifier packages, served from source; see watchPlugin.ts.
const PACKAGES = fileURLToPath(new URL('../../packages', import.meta.url));

export default defineConfig({
  // Public path the app is served under, e.g. BASE=/layout-synth/ for GitHub Pages; '/' everywhere else.
  base: process.env.BASE ?? '/',
  plugins: [react(), pageRuntime(), watchWorkspace([PACKAGES])],
  // The verifier's ajv is CommonJS; pre-bundling it up front keeps the worker from triggering a reload.
  optimizeDeps: { include: ['ajv'] },
  worker: { format: 'es' },
  test: { include: ['test/**/*.test.ts'], environment: 'node' },
});
