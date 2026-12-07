/**
 * Shared parts of the layout e2e scripts (e2e/layout-*.cjs): a static server for the test-only viewer
 * (e2e/layout/viewer.html), the real packages run through tsx, step reporting, and screenshots saved to
 * docs/layout/e2e-screenshots/<layer>/.
 */
const http = require('node:http');
const { spawnSync } = require('node:child_process');
const { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { extname, join, normalize, sep } = require('node:path');
const { chromium } = require('playwright');

const ROOT = join(__dirname, '..', '..');
const SHOTS = join(ROOT, 'docs', 'layout', 'e2e-screenshots');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff': 'font/woff' };

function serve() {
  const server = http.createServer((req, res) => {
    const path = normalize(join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!path.startsWith(ROOT + sep) || !existsSync(path) || !statSync(path).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' });
    createReadStream(path).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => {
    resolve({ url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) });
  }));
}

/** Runs a TypeScript entry point of this repo with tsx; returns its exit code and output. */
function tsx(script, args = []) {
  const run = spawnSync(join(ROOT, 'node_modules', '.bin', 'tsx'), [script, ...args], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 30 });
  if (run.error) throw run.error;
  return { code: run.status, out: run.stdout, err: run.stderr };
}

/** The verifier's CLI, as `yarn layout:verify` runs it. */
const verifyCli = (args) => tsx('packages/layout-verify/src/cli.ts', args);

const scratch = (name) => mkdtempSync(join(tmpdir(), `layout-e2e-${name}-`));
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

/** Prints a ✓/✗ line per step and keeps the results; a failed step does not stop the later ones. */
function stepper() {
  const results = [];
  const step = async (name, fn) => {
    try {
      const detail = await fn();
      results.push({ name, ok: true });
      console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ''}`);
    } catch (e) {
      results.push({ name, ok: false, detail: e.message });
      console.log(`  ✗ ${name} — ${e.message.split('\n')[0]}`);
    }
  };
  const finish = () => {
    const failed = results.filter((r) => !r.ok);
    console.log(failed.length ? `${failed.length} of ${results.length} steps failed.` : `All ${results.length} steps passed.`);
    if (failed.length) process.exitCode = 1;
  };
  return { results, step, finish };
}

const expect = (cond, message) => { if (!cond) throw new Error(message); };

/** Opens the viewer; `shoot(file, scene)` draws a scene and saves docs/layout/e2e-screenshots/<layer>/<file>. */
async function openViewer(layer) {
  const server = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${server.url}/e2e/layout/viewer.html`);
  await page.evaluate(() => window.layoutViewer.ready);
  const dir = join(SHOTS, layer);
  mkdirSync(dir, { recursive: true });
  const show = (scene) => page.evaluate((s) => window.layoutViewer.show(s), scene);
  const shoot = async (file, scene) => {
    const drawn = await show(scene);
    await page.locator('#shot').screenshot({ path: join(dir, file) });
    return drawn;
  };
  const close = async () => {
    await browser.close();
    await server.close();
  };
  return { page, show, shoot, errors, close, dir };
}

module.exports = { ROOT, tsx, verifyCli, scratch, readJson, stepper, expect, openViewer };
