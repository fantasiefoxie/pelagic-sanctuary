import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const catalog = JSON.parse(readFileSync('src/data/creatures.json', 'utf8'));
const missingBiology = catalog.creatures.filter((creature) => !Array.isArray(creature.bioFunctions) || creature.bioFunctions.length === 0);

const PORT = 4173;
const URL = `http://127.0.0.1:${PORT}/`;
const errors = [];
const warnings = [];
const shots = [];

async function screenshot(page, path) {
  try {
    await page.screenshot({ path, timeout: 8000 });
    shots.push(path);
  } catch {
    warnings.push(`screenshot unavailable: ${path}`);
  }
}

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(PORT)], {
  cwd: process.cwd(),
  stdio: ['ignore', 'pipe', 'pipe'],
});
server.stderr.on('data', (chunk) => {
  const text = String(chunk);
  if (/error/i.test(text)) errors.push(`server: ${text.trim()}`);
});

async function waitForServer() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const response = await fetch(URL);
      if (response.ok) return;
    } catch {
      void 0;
    }
    await sleep(250);
  }
  throw new Error('preview server did not start');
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
  await screenshot(page, '/tmp/opencode/pelagic-menu.png');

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
  await page.keyboard.press('KeyE');
  await page.keyboard.press('KeyQ');
  await page.keyboard.press('KeyR');
  await page.keyboard.press('KeyT');
  await page.keyboard.press('KeyF');
  await page.locator('#muteBtn').click();
  await page.locator('#muteBtn').click();
  await page.waitForTimeout(900);
  await screenshot(page, '/tmp/opencode/pelagic-play.png');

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

  await page.keyboard.press('KeyM');
  await page.waitForTimeout(250);
  const guideOpen = await page.locator('#guide').evaluate((node) => !node.classList.contains('hidden'));
  if (!guideOpen) errors.push('field guide did not open');
  await page.locator('#guideClose').click();
  await page.waitForTimeout(200);
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(250);
  const pauseOpen = await page.locator('#pause').evaluate((node) => !node.classList.contains('hidden'));
  if (!pauseOpen) errors.push('pause menu did not open');
  await page.locator('#atlasOpen').click();
  await page.waitForTimeout(250);
  const atlasOpen = await page.locator('#atlas').evaluate((node) => !node.classList.contains('hidden'));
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
  await touchPage.goto(URL, { waitUntil: 'domcontentloaded' });
  const loaded = await touchPage.waitForSelector('#menu:not(.hidden)', { timeout: 8000 }).then(() => true).catch(() => false);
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
