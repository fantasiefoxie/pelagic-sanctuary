import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

// Cross-platform scratch dir (the old hardcoded '/tmp/opencode' does not exist on Windows).
const OUT_DIR = path.join(os.tmpdir(), 'pelagic-verification');
mkdirSync(OUT_DIR, { recursive: true });

const URL = 'http://127.0.0.1:4173/';
const args = (process.env.GL_ARGS ?? '--no-sandbox --use-gl=angle --use-angle=gl --ignore-gpu-blocklist').split(' ');
const browser = await chromium.launch({ headless: false, args });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const logs = [];
page.on('console', (message) => {
  if (/error|lost|webgl/i.test(message.text())) logs.push(`${message.type()}: ${message.text().slice(0, 120)}`);
});
page.on('pageerror', (error) => logs.push(`pageerror: ${error.message}`));
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#menu:not(.hidden)', { timeout: 20000 });
await page.screenshot({ path: path.join(OUT_DIR, 'pelagic-menu-x.png'), timeout: 20000 });
await page.locator('#playBtn').click();
await page.waitForTimeout(3500);
const info = await page.evaluate(() => {
  const canvas = document.getElementById('game');
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  if (!gl) return { lost: 'no context' };
  const pixel = new Uint8Array(4);
  gl.readPixels(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  return { lost: gl.isContextLost(), pixel: [...pixel], width: canvas.width, height: canvas.height };
});
await page.screenshot({ path: path.join(OUT_DIR, 'pelagic-play-x.png'), timeout: 20000 });
console.log(JSON.stringify({ info, logs: logs.slice(0, 12) }, null, 2));
await browser.close();
