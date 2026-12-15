import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer, type ViteDevServer } from 'vite';
import { afterEach, describe, expect, it } from 'vitest';
import { watchWorkspace } from '../watchPlugin.ts';

/**
 * Vite's native resolver caches file lookups and forgets them only on the watcher's add and unlink events. A
 * workspace package outside the app's root is not watched as a directory, so a source file created there while the
 * dev server runs stayed "not found" until a restart. This builds that layout: an app root and a sibling package.
 */
const servers: ViteDevServer[] = [];
const dirs: string[] = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.close()));
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const status = async (server: ViteDevServer, path: string): Promise<number> => {
  const address = server.httpServer?.address();
  const port = typeof address === 'object' && address !== null ? address.port : 0;
  return (await fetch(`http://localhost:${port}${path}`)).status;
};

const settled = async (check: () => Promise<boolean>): Promise<boolean> => {
  for (let tries = 0; tries < 40; tries += 1) {
    if (await check()) return true;
    await new Promise((done) => setTimeout(done, 100));
  }
  return false;
};

describe('dev server and workspace packages', () => {
  it('resolves a package source file created after the server started', async () => {
    const top = mkdtempSync(join(tmpdir(), 'layout-synth-watch-'));
    dirs.push(top);
    const app = join(top, 'app');
    const pkg = join(top, 'pkg');
    mkdirSync(app);
    mkdirSync(pkg);
    writeFileSync(join(app, 'index.html'), '<script type="module" src="/main.ts"></script>');
    writeFileSync(join(app, 'main.ts'), `import { a } from '${pkg}/a.ts';\nconsole.log(a);\n`);
    writeFileSync(join(pkg, 'a.ts'), 'export const a = 1;\n');
    const server = await createServer({
      root: app, configFile: false, logLevel: 'silent', plugins: [watchWorkspace([pkg])],
      server: { port: 0, fs: { allow: [top] } }, optimizeDeps: { noDiscovery: true, include: [] },
    });
    servers.push(server);
    await server.listen();
    const module = `/@fs${pkg}/a.ts`;
    expect(await status(server, module)).toBe(200);
    // The import is written before its file, as an editor saves them: the resolver now remembers "b.ts is missing".
    writeFileSync(join(pkg, 'a.ts'), "export { b as a } from './b';\n");
    expect(await settled(async () => (await status(server, module)) === 500), 'missing import fails').toBe(true);
    writeFileSync(join(pkg, 'b.ts'), 'export const b = 2;\n');
    expect(await settled(async () => (await status(server, module)) === 200), 'created file resolves').toBe(true);
  }, 20_000);
});
