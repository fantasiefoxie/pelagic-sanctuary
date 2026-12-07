import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const catalog = JSON.parse(readFileSync('src/data/creatures.json', 'utf8'));
const missingBiology = catalog.creatures.filter((creature) => !Array.isArray(creature.bioFunctions) || creature.bioFunctions.length === 0);

const PORT = 4173;
const URL = `http://127.0.0.1:${PORT}/`;
// Cross-platform scratch dir (the old hardcoded '/tmp/opencode' does not exist on Windows).
const OUT_DIR = path.join(os.tmpdir(), 'pelagic-verification');
mkdirSync(OUT_DIR, { recursive: true });
const errors = [];
const warnings = [];
const shots = [];

async function screenshot(page, path) {
  try {
    await page.screenshot({ path, timeout: 20000 });
    shots.push(path);
  } catch {
    warnings.push(`screenshot unavailable: ${path}`);
  }
}

// --strictPort: fail loudly instead of silently serving on 4174 while tests hit a stale server on 4173.
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
  cwd: process.cwd(),
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverExited = false;
server.on('exit', () => { serverExited = true; });
server.stderr.on('data', (chunk) => {
  const text = String(chunk);
  if (/error/i.test(text)) errors.push(`server: ${text.trim()}`);
});

async function waitForServer() {
  for (let i = 0; i < 60; i += 1) {
    if (serverExited) throw new Error(`preview server exited early — port ${PORT} is likely held by a stale preview server; kill it and retry`);
    try {
      const response = await fetch(URL);
      if (response.ok) return;
    } catch {
      void 0;
    }
    await sleep(250);
  }
  throw new Error(`preview server did not start on port ${PORT} within 15s`);
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'error') errors.push(`console: ${text}`);
    else if (message.type() === 'warning' && /shader|webgl/i.test(text)) warnings.push(text);
  });

  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('#menu:not(.hidden)', { timeout: 15000 });
  const onboardingVisible = await page.locator('#onboarding').evaluate((node) => !node.classList.contains('hidden'));
  if (onboardingVisible) {
    await page.locator('#onbDont').check();
    await page.locator('#onbStart').click();
  }
  const cards = await page.locator('#grid .card').count();
  if (cards < 100) errors.push(`expected 100+ creature cards, got ${cards}`);
  await page.locator('#bioFilter').selectOption('electroreception');
  const bioCards = await page.locator('#grid .card').count();
  if (bioCards < 1 || bioCards >= cards) errors.push(`biology filter failed: ${bioCards} of ${cards}`);
  await page.locator('#bioFilter').selectOption('all');
  await screenshot(page, path.join(OUT_DIR, 'pelagic-menu.png'));

  await page.locator('#sort').selectOption('name');
  await page.waitForTimeout(200);
  const firstSorted = await page.locator('#grid .card .nm').first().textContent();
  if (!firstSorted || firstSorted[0] !== 'A') errors.push(`name sort failed: ${firstSorted}`);
  await page.locator('#grid .card').nth(1).click();
  const before = await page.locator('#dName').textContent();
  await page.keyboard.press('ArrowRight');
  const after = await page.locator('#dName').textContent();
  if (before === after) errors.push('keyboard creature navigation did not change selection');
  await page.waitForTimeout(350);
  await page.locator('#playBtn').click();
  await page.waitForSelector('#menu', { state: 'hidden', timeout: 10000 });
  await page.waitForTimeout(1800);

  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1300);
  await page.keyboard.up('KeyW');
  // Space the action keys 200ms apart (manager probe): back-to-back presses wedge
  // Playwright's click on #muteBtn in headless swiftshader. Root cause (probed):
  // KeyF's photo capture does a synchronous render + toDataURL + download, after
  // which in-page rAF/timer callbacks stall (game frames froze 124->128 in 15s and
  // a 50ms setInterval recorder never fired) while a click actionability wait is
  // pending, so the rAF-based stability check never passes and click() times out
  // at 30s. The button itself never moves or gets covered: rect stayed
  // (1176,12,42x42) and elementFromPoint at its centre was the button at every
  // sample. With gaps the click succeeds in ~120ms. Not a game bug — test fix.
  for (const key of ['KeyE', 'KeyQ', 'KeyR', 'KeyT', 'KeyF']) {
    await page.keyboard.press(key);
    await page.waitForTimeout(200);
  }
  // Let the photograph transient (body.photo-mode, ~1.1s) clear before clicking.
  // Poll from Node via evaluate: in-page timers/rAF are exactly what stalls after
  // the photo capture, so waitForFunction(setInterval) never observes the clear,
  // while repeated evaluate calls pump the headless page's frame loop (probed:
  // frames advance and photo-mode clears ~1s under evaluate polling).
  {
    const deadline = Date.now() + 20000;
    for (;;) {
      const photoMode = await page.evaluate(() => document.body.classList.contains('photo-mode')).catch(() => true);
      if (!photoMode) break;
      if (Date.now() > deadline) { warnings.push('photo-mode did not clear before mute click'); break; }
      await page.waitForTimeout(200);
    }
    // Playwright's stability check needs live rAFs; after the photo stall the
    // loop can still be wedged even once photo-mode clears. Wait (via Node-side
    // evaluate polls, which pump the loop) until audit frames actually advance.
    const frameDeadline = Date.now() + 30000;
    let lastFrames = await page.evaluate(() => window.__pelagicAudit?.sample?.().frames ?? -1).catch(() => -1);
    for (;;) {
      await page.waitForTimeout(300);
      const frames = await page.evaluate(() => window.__pelagicAudit?.sample?.().frames ?? -1).catch(() => -1);
      if (frames > lastFrames) { lastFrames = frames; break; }
      if (Date.now() > frameDeadline) { warnings.push('frame loop did not advance before mute click'); break; }
    }
  }
  await page.locator('#muteBtn').click({ timeout: 60000 });
  await page.locator('#muteBtn').click({ timeout: 60000 });
  await page.waitForTimeout(900);
  await screenshot(page, path.join(OUT_DIR, 'pelagic-play.png'));

  const hudVisible = await page.evaluate(() => {
    const canvas = document.getElementById('hud');
    if (!(canvas instanceof HTMLCanvasElement)) return false;
    const context = canvas.getContext('2d');
    if (!context) return false;
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let painted = 0;
    for (let i = 3; i < data.length; i += 400) if (data[i] > 0) painted += 1;
    return painted > 50;
  });
  if (!hudVisible) errors.push('HUD canvas appears empty');

  // Poll overlay open-state from Node (evaluate pumps the headless frame loop,
  // same rationale as the photo-mode poll above): a fixed 250ms wait flaked
  // under heavy host CPU load in independent verification.
  const waitOverlayOpen = async (selector) => {
    const deadline = Date.now() + 10000;
    for (;;) {
      const open = await page.locator(selector).evaluate((node) => !node.classList.contains('hidden')).catch(() => false);
      if (open) return true;
      if (Date.now() > deadline) return false;
      await page.waitForTimeout(200);
    }
  };
  await page.keyboard.press('KeyM');
  const guideOpen = await waitOverlayOpen('#guide');
  if (!guideOpen) errors.push('field guide did not open');
  await page.locator('#guideClose').click();
  await page.waitForTimeout(200);
  await page.keyboard.press('KeyP');
  const pauseOpen = await waitOverlayOpen('#pause');
  if (!pauseOpen) errors.push('pause menu did not open');
  await page.locator('#atlasOpen').click();
  const atlasOpen = await waitOverlayOpen('#atlas');
  if (!atlasOpen) errors.push('world atlas did not open');
  await page.locator('#atlasClose').click();
  await page.waitForTimeout(150);
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(200);
  const qualityBefore = await page.locator('#qualityBtn').textContent();
  await page.locator('#qualityBtn').click();
  const qualityAfter = await page.locator('#qualityBtn').textContent();
  if (qualityBefore === qualityAfter) errors.push('quality toggle did not change');
  await page.locator('#qualityBtn').click();
  await page.locator('#resumeBtn').click();
  await page.waitForTimeout(700);

  for (let cycle = 0; cycle < 3; cycle += 1) {
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(180);
    await page.locator('#menuBtn').click();
    await page.waitForTimeout(180);
    await page.locator('#playBtn').click();
    await page.waitForTimeout(350);
  }
  const survivedCycles = await page.locator('#menu').evaluate((node) => node.classList.contains('hidden'));
  if (!survivedCycles) errors.push('game did not resume after repeated start/quit cycles');

  const webgl = await page.evaluate(() => {
    const canvas = document.getElementById('game');
    if (!(canvas instanceof HTMLCanvasElement)) return false;
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  });
  if (!webgl) errors.push('WebGL context unavailable');

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const touchPage = await mobile.newPage();
  touchPage.on('pageerror', (error) => {
    if (!/WebGL/i.test(error.message)) errors.push(`mobile pageerror: ${error.message}`);
    else warnings.push(`mobile WebGL unavailable in headless: ${error.message}`);
  });
  // Generous timeout + one retry: under heavy host load the mobile-context
  // navigation repeatedly starved past Playwright's 30s default in
  // verification (desktop flow unaffected), while idle runs pass instantly.
  try {
    await touchPage.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  } catch {
    warnings.push('mobile navigation timed out once; retrying');
    await touchPage.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  }
  const loaded = await touchPage.waitForSelector('#menu:not(.hidden)', { timeout: 15000 }).then(() => true).catch(() => false);
  let touchVisible = false;
  if (loaded) {
    await touchPage.evaluate(() => document.getElementById('playBtn').click());
    await touchPage.waitForTimeout(900);
    touchVisible = await touchPage.locator('#touch').evaluate((node) => !node.classList.contains('hidden'));
  }
  const touchButtons = await touchPage.locator('#touch .tbtn').count();
  if (touchButtons < 4) errors.push(`touch UI missing: buttons=${touchButtons}`);
  await mobile.close();

  if (missingBiology.length > 0) errors.push(`${missingBiology.length} creatures missing biological functions`);

  console.log(JSON.stringify({
    cards,
    firstSorted,
    touchVisible,
    touchButtons,
    hudVisible,
    guideOpen,
    pauseOpen,
    webgl,
    warnings: warnings.slice(0, 8),
    errors,
    screenshots: shots,
  }, null, 2));
  if (errors.length > 0) process.exitCode = 1;
} catch (error) {
  console.error(error);
  console.error(JSON.stringify({ errors, warnings }, null, 2));
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
