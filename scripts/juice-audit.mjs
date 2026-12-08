import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const argValue = (name) => {
  const hit = process.argv.find((a) => a.startsWith(`${name}=`));
  if (!hit) return undefined;
  const value = Number(hit.split('=')[1]);
  return Number.isFinite(value) ? value : undefined;
};
// Sharding (--offset/--limit/--port) lets verify:full run as sequential
// checkpoints (or parallel shards on separate ports) instead of one
// hour-plus invocation under SwiftShader (~20s per creature).
const PORT = argValue('--port') ?? 4176;
const URL = `http://127.0.0.1:${PORT}/?debug=juice`;
// Cross-platform scratch dir (the old hardcoded '/tmp/opencode' does not exist on Windows).
const OUT_DIR = path.join(os.tmpdir(), 'pelagic-verification');
mkdirSync(OUT_DIR, { recursive: true });
const REPORT_PATH = path.join(OUT_DIR, 'juice-audit.json');
const ALL = process.argv.includes('--all');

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

let browser;
async function closeBrowser() {
  if (!browser) return;
  await Promise.race([browser.close().catch(() => undefined), sleep(2000)]);
  browser = undefined;
}

async function openPage() {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const next = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader'] });
      const candidate = await next.newPage({ viewport: { width: 1280, height: 800 } });
      await candidate.goto(URL, { waitUntil: 'domcontentloaded' });
      const ready = await candidate.waitForFunction(() => Boolean(window.__pelagicAudit), { timeout: 12000 }).then(() => true).catch(() => false);
      if (ready) {
        await closeBrowser();
        browser = next;
        return candidate;
      }
      await Promise.race([next.close().catch(() => undefined), sleep(2000)]);
    } catch { void 0; }
    await sleep(1500);
  }
  throw new Error('audit API unavailable after 3 attempts');
}

try {
  await waitForServer();
  let page = await openPage();

  const spriteIssues = await page.evaluate(() => window.__pelagicAudit.sprites());
  // Geometry connectivity: every part of every rig must touch the body
  // component (catches floating fins/eyes/decorations across all 199).
  const rigIssues = await page.evaluate(() => window.__pelagicAudit.rigAudit());
  const creatures = await page.evaluate(() => window.__pelagicAudit.list());
  const representative = [];
  const seenBodies = new Set();
  for (const creature of creatures) {
    if (!seenBodies.has(creature.body)) { seenBodies.add(creature.body); representative.push(creature); }
  }
  const offset = argValue('--offset') ?? 0;
  const limit = argValue('--limit') ?? Number.POSITIVE_INFINITY;
  const targets = ALL ? creatures.slice(offset, offset + limit) : representative;

  const actions = ['swim', 'turn', 'boost', 'eat', 'call', 'bond', 'bio', 'photo', 'ascend', 'descend', 'look', 'guide', 'pause'];
  const failures = [];
  let checks = 0;

  for (const [index, creature] of targets.entries()) {
    if (index > 0 && index % 25 === 0) {
      console.log(`juice-audit: ${index}/${targets.length} creatures done (${failures.length} failures so far)`);
      page = await openPage();
    }
    await page.evaluate((id) => window.__pelagicAudit.start(id), creature.id);
    await sleep(120);
    await page.evaluate(() => window.__pelagicAudit.npc());
    await sleep(180);
    for (const action of actions) {
      await page.evaluate(() => window.__pelagicAudit.resume());
      await sleep(60);
      const before = await page.evaluate(() => window.__pelagicAudit.sample());
      const frames = action === 'photo' || action === 'guide' || action === 'pause' ? 1 : 3;
      let after = await page.evaluate(() => window.__pelagicAudit.sample());
      let issues = [];
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const frameBefore = Number(after.frames);
        if (action === 'bio') await page.evaluate(() => window.__pelagicAudit.bio());
        else await page.evaluate(([name, count]) => window.__pelagicAudit.press(name, count), [action, frames]);
        after = await page.evaluate(() => window.__pelagicAudit.sample());
        for (let wait = 0; wait < 20 && Number(after.frames) - frameBefore < 2; wait += 1) {
          await sleep(80);
          after = await page.evaluate(() => window.__pelagicAudit.sample());
        }
        const delta = (key) => Number(after[key]) - Number(before[key]);
        issues = [];
        if (action === 'swim' && delta('speed') < 0.05 && Math.abs(delta('vx')) < 0.1 && delta('pulses') < 1) issues.push('no swim response');
        if (action === 'turn' && Math.abs(delta('yaw')) < 0.01) issues.push('no turn response');
        if (action === 'boost' && delta('speed') < 0.1 && delta('bursts') < 1 && delta('pulses') < 1) issues.push('no boost response');
        if (action === 'call' && delta('sfx') < 1 && delta('bursts') < 1) issues.push('no call feedback');
        if (action === 'bio' && delta('bioTriggers') < 1 && delta('sfx') < 1) issues.push('no bio feedback');
        if (action === 'photo' && delta('photos') < 1 && delta('sfx') < 1) issues.push('no photo feedback');
        if (action === 'ascend' && delta('vy') < 0.05) issues.push('no ascent response');
        if (action === 'descend' && delta('vy') > -0.05) issues.push('no descent response');
        if (action === 'look' && Math.abs(delta('yaw')) < 0.01) issues.push('no look response');
        if (action === 'guide' && !after.guide) issues.push('guide did not open');
        if (action === 'pause' && !after.paused) issues.push('pause did not engage');
        if (!Number.isFinite(Number(after.speed)) || !Number.isFinite(Number(after.vy))) issues.push('non-finite player state');
        if (issues.length === 0) break;
      }
      checks += 1;
      if (issues.length > 0) failures.push({ creature: creature.id, name: creature.name, body: creature.body, action, issues, before, after });
      if (action === 'guide' || action === 'pause') {
        await page.evaluate(() => window.__pelagicAudit.press('pause', 1));
        await sleep(100);
      }
    }
  }

  const report = {
    timestamp: new Date().toISOString(),
    mode: ALL ? `all-creatures offset=${offset} limit=${targets.length} port=${PORT}` : `representative-${representative.length}-body-plans`,
    creaturesChecked: targets.length,
    actionsChecked: actions.length,
    checks,
    spriteIssues,
    rigIssues,
    failures,
  };
  writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    mode: report.mode, creatures: report.creaturesChecked, checks,
    spriteIssues: spriteIssues.length, rigIssues: rigIssues.length, failures: failures.length,
    firstFailures: failures.slice(0, 8).map((f) => `${f.name}/${f.action}: ${f.issues.join(', ')}`),
    report: REPORT_PATH,
  }, null, 2));
  if (spriteIssues.length > 0 || rigIssues.length > 0 || failures.length > 0) process.exitCode = 1;
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await closeBrowser();
  server.kill('SIGTERM');
}
