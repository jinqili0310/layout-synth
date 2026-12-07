/**
 * The layout editor for the e2e scripts: uses EDITOR_URL (or a server already answering on port 3002) when there is
 * one, otherwise starts `vite` for apps/editor and stops it again at the end.
 */
const { spawn } = require('node:child_process');
const { join } = require('node:path');

const PORT = 3002;
const ROOT = join(__dirname, '..');

async function answers(url) {
  try {
    const res = await fetch(url);
    return res.ok;
  } catch {
    return false;
  }
}

async function startEditor() {
  const given = process.env.EDITOR_URL;
  if (given) return { url: given, stop: async () => undefined };
  const url = `http://localhost:${PORT}`;
  if (await answers(url)) return { url, stop: async () => undefined };
  const vite = join(ROOT, 'node_modules', '.bin', 'vite');
  const child = spawn(vite, ['--port', String(PORT), '--strictPort'], { cwd: join(ROOT, 'apps', 'editor'), stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', (d) => { output += d; });
  child.stderr.on('data', (d) => { output += d; });
  const deadline = Date.now() + 60_000;
  while (!(await answers(url))) {
    if (child.exitCode !== null || Date.now() > deadline) {
      child.kill();
      throw new Error(`the editor did not start:\n${output}`);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  const stop = () => new Promise((resolve) => {
    if (child.exitCode !== null) return resolve();
    child.once('exit', () => resolve());
    child.kill();
  });
  return { url, stop };
}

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
  return { results, step };
}

const expect = (cond, message) => { if (!cond) throw new Error(message); };

/** Waits until the worker has answered every request the editor sent. */
async function settled(page, timeout = 60_000) {
  await page.waitForFunction(() => document.querySelector('[data-testid=status]')?.getAttribute('data-busy') === '0', null, { timeout });
  await page.waitForTimeout(120);
  await page.waitForFunction(() => document.querySelector('[data-testid=status]')?.getAttribute('data-busy') === '0', null, { timeout });
}

module.exports = { startEditor, stepper, expect, settled };
