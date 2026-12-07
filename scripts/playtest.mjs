import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const PORT = 4177;
const URL = `http://127.0.0.1:${PORT}/`;
const issues = [];
const notes = [];
// --strictPort: fail loudly instead of silently serving on the next port while tests hit a stale server.
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
  cwd: process.cwd(), stdio: 'ignore',
});
let serverExited = false;
server.on('exit', () => { serverExited = true; });

async function waitForServer() {
  for (let i = 0; i < 60; i += 1) {
    if (serverExited) throw new Error(`preview server exited early — port ${PORT} is likely held by a stale preview server; kill it and retry`);
    try { if ((await fetch(URL)).ok) return; } catch { void 0; }
    await sleep(200);
  }
  throw new Error(`preview server did not start on port ${PORT} within 12s`);
}

const targets = [
  { name: 'Great White Shark', zone: 'apex fish' },
  { name: 'Clownfish', zone: 'reef fish' },
  { name: 'Common Octopus', zone: 'cephalopod' },
  { name: 'Emperor Penguin', zone: 'polar bird' },
  { name: 'Green Sea Turtle', zone: 'air-breathing reptile' },
  { name: 'Giant Tube Worm', zone: 'sessile' },
  { name: 'Blue Whale', zone: 'filter-feeding mammal' },
  { name: 'Firefly Squid', zone: 'bioluminescent deep' },
];

async function runTarget(target) {
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', (error) => {
    if (!/WebGL unavailable/i.test(error.message)) issues.push(`${target.name} PAGEERROR ${error.message.slice(0, 160)}`);
  });
  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'error' && !/WebGL|GL_INVALID|context lost/i.test(text)) issues.push(`${target.name} CONSOLE ${text.slice(0, 160)}`);
  });
  try {
    await page.goto(URL, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#menu:not(.hidden)', { timeout: 12000 });
    if (await page.locator('#onboarding').evaluate((node) => !node.classList.contains('hidden'))) {
      await page.locator('#onbDont').check();
      await page.locator('#onbStart').click();
    }
    await page.locator('#search').fill(target.name);
    await page.waitForTimeout(120);
    const card = page.locator('#grid .card').first();
    const cardName = await card.locator('.nm').textContent();
    if (cardName !== target.name) issues.push(`${target.name} search selected ${cardName}`);
    await card.click();
    await page.locator('#playBtn').click();
    await page.waitForTimeout(600);

    await page.keyboard.down('KeyW');
    await page.keyboard.down('ShiftLeft');
    await page.waitForTimeout(800);
    await page.keyboard.up('ShiftLeft');
    await page.keyboard.up('KeyW');
    await page.keyboard.press('KeyE');
    await page.keyboard.press('KeyQ');
    await page.keyboard.press('KeyR');
    await page.keyboard.press('KeyF');
    await page.keyboard.press('Space');
    await page.waitForTimeout(300);
    await page.keyboard.press('ControlLeft');
    await page.mouse.move(640, 400);
    await page.mouse.down();
    await page.mouse.move(760, 450, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(700);

    const sample = await page.evaluate(() => window.__pelagicAudit.sample());
    if (!Number.isFinite(sample.speed) || !Number.isFinite(sample.depth) || !Number.isFinite(sample.yaw)) {
      issues.push(`${target.name} non-finite sample ${JSON.stringify(sample)}`);
    }
    if (sample.health <= 0) issues.push(`${target.name} died during normal play`);

    const selfTests = await page.evaluate(() => window.__pelagicAudit.runSelfTests());
    for (const [key, result] of Object.entries(selfTests)) {
      if (!result.pass) issues.push(`${target.name} SELFTEST ${key} ${result.detail ?? ''}`);
    }

    await page.keyboard.press('KeyM');
    await page.waitForTimeout(250);
    if (!(await page.locator('#guide').evaluate((node) => !node.classList.contains('hidden')))) issues.push(`${target.name} guide failed`);
    await page.locator('#guideClose').click();
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(200);
    if (!(await page.locator('#pause').evaluate((node) => !node.classList.contains('hidden')))) issues.push(`${target.name} pause failed`);
    await page.locator('#atlasOpen').click();
    await page.waitForTimeout(250);
    if (!(await page.locator('#atlas').evaluate((node) => !node.classList.contains('hidden')))) issues.push(`${target.name} atlas failed`);
    await page.locator('#atlasClose').click();
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(150);
    if (!(await page.locator('#pause').evaluate((node) => !node.classList.contains('hidden')))) issues.push(`${target.name} re-pause failed`);
    await page.locator('#hudBtn').click();
    await page.locator('#hudBtn').click();
    await page.locator('#msgBtn').click();
    await page.locator('#msgBtn').click();
    await page.locator('#msgBtn').click();
    await page.locator('#tideBtn').click();
    await page.waitForTimeout(500);
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(150);
    await page.locator('#menuBtn').click();
    await page.waitForTimeout(300);
    if (!(await page.locator('#menu').evaluate((node) => !node.classList.contains('hidden')))) issues.push(`${target.name} return to menu failed`);

    notes.push(`${target.name} (${target.zone}): speed=${sample.speed.toFixed(2)} depth=${sample.depth.toFixed(1)} xp=${sample.xp} bio=${sample.bioTriggers} rank=${sample.masteryRank ?? 'n/a'}`);
  } catch (error) {
    issues.push(`${target.name} FAILED ${String(error).slice(0, 220)}`);
  } finally {
    await browser.close();
  }
}

try {
  await waitForServer();
  for (const target of targets) await runTarget(target);
  console.log(JSON.stringify({ issues, notes }, null, 2));
  if (issues.length > 0) process.exitCode = 1;
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  server.kill('SIGTERM');
}
