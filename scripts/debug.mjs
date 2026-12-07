import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const URL = 'http://127.0.0.1:4173/';
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4173'], { stdio: 'ignore' });
for (let i = 0; i < 50; i += 1) {
  try { if ((await fetch(URL)).ok) break; } catch { void 0; }
  await sleep(200);
}
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
await page.addInitScript(() => {
  document.addEventListener('webglcontextlost', (event) => {
    console.log(`CTXLOST status=${event.statusMessage} target=${event.target.id}`);
  }, true);
  for (const proto of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
    const original = proto.getExtension;
    proto.getExtension = function (name) {
      const extension = original.call(this, name);
      if (name === 'WEBGL_lose_context' && extension && !extension.__wrapped) {
        const lose = extension.loseContext.bind(extension);
        extension.loseContext = function () {
          console.log(`LOSE_CONTEXT_CALLED ${new Error().stack}`);
          return lose();
        };
        extension.__wrapped = true;
      }
      return extension;
    };
  }
});
const logs = [];
page.on('console', (message) => logs.push(`${message.type()}: ${message.text()}`));
page.on('pageerror', (error) => logs.push(`pageerror: ${error.message}`));
await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForSelector('#menu:not(.hidden)');
await page.locator('#playBtn').click();
await page.waitForTimeout(2500);
const info = await page.evaluate(() => {
  const canvas = document.getElementById('game');
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  if (!gl) return { error: 'no gl' };
  const pixels = new Uint8Array(4);
  gl.readPixels(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  return {
    width: canvas.width,
    height: canvas.height,
    lost: gl.isContextLost(),
    version: gl.getParameter(gl.VERSION),
    renderer: gl.getParameter(gl.RENDERER),
    centerPixel: [...pixels],
    style: getComputedStyle(canvas).cssText.slice(0, 100),
  };
});
console.log(JSON.stringify({ info, logs: logs.slice(0, 40) }, null, 2));
await browser.close();
server.kill('SIGTERM');
