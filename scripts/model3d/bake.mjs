// Dev-time bake: renders each teaching model with three.js in headless Chromium and writes
// WebP sprite atlases plus a manifest into public/model3d. Not part of the app bundle.
// Usage: node scripts/model3d/bake.mjs <meta.json> [--only id1,id2]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const outDir = path.join(root, 'public', 'model3d');
const metaPath = process.argv[2];
const oi = process.argv.indexOf('--only');
const only = oi > 0 ? process.argv[oi + 1].split(',') : null;
const FRAMES = 24;
const SIZES = [512, 256];
const QUALITY = Number(process.env.M3D_Q ?? 0.74);
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = null;
  if (u === '/' || u === '/index.html') file = path.join(here, 'page', 'index.html');
  else if (u === '/scenes.js') file = path.join(here, 'page', 'scenes.js');
  else if (u.startsWith('/node_modules/')) file = path.join(here, u);
  if (!file || !path.resolve(file).startsWith(here)) {
    res.writeHead(404).end();
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' }).end(data);
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-sandbox'],
});
try {
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 1024 } });
  let page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('page error:', String(e.message ?? e).slice(0, 200)));
  const openPage = async () => {
    // A fresh page per model keeps the WebGL context from degrading over long runs.
    await page.goto(`http://127.0.0.1:${port}/?r=${Date.now()}`);
    await page.waitForFunction(() => window.__ready || window.__err, null, { timeout: 60000 });
    if (await page.evaluate(() => window.__err ?? null)) throw new Error('3D renderer unavailable');
  };

  fs.mkdirSync(outDir, { recursive: true });
  const mpath = path.join(outDir, 'manifest.json');
  const manifest = fs.existsSync(mpath) && only ? JSON.parse(fs.readFileSync(mpath, 'utf8')) : { version: 1, frames: FRAMES, sizes: SIZES, models: {} };
  for (const m of meta) {
    if (only && !only.includes(m.id)) continue;
    await openPage();
    for (const clip of [null, ...(m.clips ?? []).map((c) => c.id)]) {
      const key = `${m.id}|${clip ?? 'turn'}`;
      const t0 = Date.now();
      const render = () =>
        page.evaluate(([id, c, n, sizes, q, pitch]) => window.renderAtlas(id, c, n, sizes, q, pitch), [m.id, clip, FRAMES, SIZES, QUALITY, m.pitch]);
      let r = null;
      for (let attempt = 0; attempt < 2 && !r; attempt++) {
        // A render that stalls is abandoned and retried on a fresh page.
        r = await Promise.race([render(), new Promise((res) => setTimeout(() => res(null), 240000))]);
        if (!r) {
          console.error('stalled, retrying', key);
          await page.close().catch(() => {});
          page = await ctx.newPage();
          page.on('pageerror', (e) => console.error('page error:', String(e.message ?? e).slice(0, 200)));
          await openPage();
        }
      }
      if (!r) throw new Error('render stalled twice: ' + key);
      const files = {};
      for (const S of SIZES) {
        const name = `${m.id}${clip ? '-' + clip : ''}-${S}.webp`;
        fs.writeFileSync(path.join(outDir, name), Buffer.from(r.images[S].split(',')[1], 'base64'));
        files[S] = name;
      }
      manifest.models[key] = { cols: r.cols, rows: r.rows, n: FRAMES, files, boxes: r.boxes };
      console.log(key, `${Date.now() - t0} ms`);
    }
  }
  fs.writeFileSync(mpath, JSON.stringify(manifest));
  let total = 0;
  for (const f of fs.readdirSync(outDir)) total += fs.statSync(path.join(outDir, f)).size;
  console.log('total bytes in public/model3d:', total);
} finally {
  await browser.close();
  server.close();
}
