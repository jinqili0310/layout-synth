/**
 * Recordings for the design proof, encoded from screenshots: one JPEG frame per step piped into ffmpeg, so a frame
 * shows exactly one measured state and the file stays small. A system ffmpeg makes an mp4 (H.264); otherwise the
 * ffmpeg Playwright installs for its own recorder makes a webm (VP8). With neither, `encoderFor` returns undefined
 * and record.cjs falls back to Playwright's recordVideo.
 */
const { spawn, spawnSync } = require('node:child_process');
const { existsSync, readdirSync } = require('node:fs');
const { homedir } = require('node:os');
const { join } = require('node:path');
const { once } = require('node:events');

const FPS = 10;

function playwrightFfmpeg() {
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, join(homedir(), 'Library', 'Caches', 'ms-playwright'), join(homedir(), '.cache', 'ms-playwright')];
  for (const root of roots.filter((r) => r && existsSync(r))) {
    for (const dir of readdirSync(root).filter((d) => d.startsWith('ffmpeg')).sort().reverse()) {
      const bin = readdirSync(join(root, dir)).find((f) => f.startsWith('ffmpeg'));
      if (bin) return join(root, dir, bin);
    }
  }
  return undefined;
}

const encoders = (bin) => spawnSync(bin, ['-hide_banner', '-encoders'], { encoding: 'utf8' }).stdout || '';

/** The ffmpeg to use and the container it can write: mp4 with a system ffmpeg, webm (VP8 or VP9) with Playwright's. */
function encoderFor() {
  if (encoders('ffmpeg').includes('libx264')) {
    return { bin: 'ffmpeg', ext: 'mp4', codec: ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '28', '-preset', 'slow'] };
  }
  const bin = playwrightFfmpeg();
  if (!bin) return undefined;
  const list = encoders(bin);
  if (/^\s*V\S*\s+libvpx\s/m.test(list)) return { bin, ext: 'webm', codec: ['-c:v', 'libvpx', '-b:v', '700k', '-crf', '12', '-deadline', 'good', '-auto-alt-ref', '0'] };
  if (list.includes('libvpx-vp9')) return { bin, ext: 'webm', codec: ['-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '42', '-deadline', 'realtime', '-cpu-used', '8', '-row-mt', '1'] };
  return undefined;
}

/** Starts an encoder writing `path` (without extension); `frame(page, n)` adds the page as it is now, n times. */
function openEncoder(encoder, path) {
  const file = `${path}.${encoder.ext}`;
  const args = ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', 'pipe:0', ...encoder.codec, '-an', file];
  const child = spawn(encoder.bin, args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let errors = '';
  child.stderr.on('data', (d) => { errors += d; });
  const exited = once(child, 'exit').then(([code]) => { throw new Error(`ffmpeg exited (${code}): ${errors}`); });
  exited.catch(() => undefined);
  const frame = async (page, n = 1) => {
    const jpeg = await page.screenshot({ type: 'jpeg', quality: 88, animations: 'disabled', caret: 'hide' });
    if (child.exitCode !== null) await exited;
    for (let i = 0; i < n; i++) if (!child.stdin.write(jpeg)) await Promise.race([once(child.stdin, 'drain'), exited]);
  };
  const close = async () => {
    child.stdin.end();
    const [code] = child.exitCode === null ? await once(child, 'exit') : [child.exitCode];
    if (code !== 0) throw new Error(`ffmpeg failed (${code}): ${errors}`);
    return file;
  };
  return { frame, close, file };
}

module.exports = { encoderFor, openEncoder, FPS };
