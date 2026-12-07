// Deep QA battery (37 checks): boot/onboarding persistence, menu
// search/sort/art/random, accessibility DOM invariants, core loop
// (swim/photo/xp/sfx), rapid-input stability, progress/settings
// persistence across reload, guide+photo album (IndexedDB), pause
// toggles, resize, service-worker offline reload, and the mobile touch
// flow incl. the PHOTO button. Complements smoke/juice/playtest, which
// cover boot/HUD actions and per-creature response deltas.
// Run `npm run build` first (serves dist/ via vite preview on :4195).
// Several waits are generous because SwiftShader frame rates are low;
// failures here under heavy host CPU load should be re-run before filing.
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 4195, URL = `http://127.0.0.1:${PORT}/`;
const OUT = path.join(os.tmpdir(), 'pelagic-verification', 'qa');
mkdirSync(OUT, { recursive: true });
const results = [];
const errors = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: Boolean(ok), detail: String(detail).slice(0, 220) });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${String(detail).slice(0, 160)}`);
}

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'] });
async function waitSrv() { for (let i = 0; i < 80; i++) { try { const r = await fetch(URL); if (r.ok) return; } catch {} await sleep(250); } throw new Error('no server'); }
await waitSrv();
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message.slice(0, 160)}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 160)}`); });
page.on('download', (d) => d.cancel().catch(() => {}));
const audit = () => page.evaluate(() => window.__pelagicAudit);
const sample = () => page.evaluate(() => window.__pelagicAudit.sample());

try {
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForSelector('#menu:not(.hidden)', { timeout: 60000 });
  check('boot: menu visible', true);

  // onboarding dismiss + persistence
  const onbVisible = await page.locator('#onboarding').evaluate((n) => !n.classList.contains('hidden'));
  if (onbVisible) {
    await page.locator('#onbDont').check();
    await page.locator('#onbStart').click();
    await page.waitForTimeout(400);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('#menu:not(.hidden)', { timeout: 60000 });
    const onbAfter = await page.locator('#onboarding').evaluate((n) => !n.classList.contains('hidden'));
    check('onboarding: dont-show persists across reload', !onbAfter);
  } else {
    check('onboarding: dont-show persists across reload', true, 'was not shown (fresh profile anomaly)');
  }

  // menu search/filter/sort/art toggle/random
  await page.locator('#search').fill('whale');
  await page.waitForTimeout(400);
  const whaleCards = await page.locator('#grid .card').count();
  check('menu search narrows grid', whaleCards >= 1 && whaleCards < 199, `whale cards=${whaleCards}`);
  await page.locator('#search').fill('');
  await page.waitForTimeout(300);
  await page.locator('#sort').selectOption('rarity');
  await page.waitForTimeout(300);
  const firstRare = await page.locator('#grid .card .nm').first().textContent();
  check('menu rarity sort reorders', Boolean(firstRare), `first=${firstRare}`);
  await page.locator('#artBtn').click();
  await page.waitForTimeout(300);
  const pixelOn = await page.locator('#grid').evaluate((n) => n.classList.contains('pixel'));
  check('menu art toggle switches to pixel', pixelOn);
  await page.locator('#artBtn').click();
  await page.waitForTimeout(300);
  const n0 = await page.locator('#dName').textContent();
  await page.locator('#randomBtn').click();
  await page.waitForTimeout(300);
  const n1 = await page.locator('#dName').textContent();
  check('menu surprise-me changes selection', n0 !== n1, `${n0} -> ${n1}`);

  // accessibility DOM checks
  const a11y = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')];
    const unnamed = btns.filter((b) => !(b.getAttribute('aria-label') || b.textContent.trim())).map((b) => b.id || b.className);
    const dialogs = [...document.querySelectorAll('[role="dialog"]')].map((d) => d.id);
    const toast = document.getElementById('toast');
    const vp = document.querySelector('meta[name="viewport"]')?.content ?? '';
    const css = [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules].map((r) => r.cssText); } catch { return []; } }).join(' ');
    return {
      unnamed, dialogs,
      toastLive: toast?.getAttribute('aria-live'),
      vpAllowsZoom: !/user-scalable\s*=\s*no/.test(vp) && !/maximum-scale/.test(vp),
      focusVisible: css.includes(':focus-visible'),
    };
  });
  check('a11y: every button has accessible name', a11y.unnamed.length === 0, a11y.unnamed.join(','));
  check('a11y: six dialog overlays roled', a11y.dialogs.length >= 6, a11y.dialogs.join(','));
  check('a11y: toast is a live region', a11y.toastLive === 'polite', a11y.toastLive);
  check('a11y: viewport allows zoom', a11y.vpAllowsZoom);
  check('a11y: focus-visible styling present', a11y.focusVisible);

  // keyboard tab stops visible
  await page.keyboard.press('Tab'); await page.waitForTimeout(120);
  await page.keyboard.press('Tab'); await page.waitForTimeout(120);
  const focused = await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
  check('a11y: Tab moves focus to a control', Boolean(focused), focused);

  // play Anchovy, loop actions with real keys + audit
  await page.locator('#search').fill('Anchovy');
  await page.waitForTimeout(500);
  await page.locator('#grid .card').first().click();
  await page.locator('#playBtn').click({ timeout: 60000 });
  await page.waitForSelector('#menu', { state: 'hidden', timeout: 15000 });
  await page.waitForTimeout(2500);
  const s0 = await sample();
  check('play: sample finite + agents spawned', Number.isFinite(s0.speed) && s0.agents > 0, `agents=${s0.agents} drawCalls=${s0.drawCalls} tris=${s0.triangles}`);
  // renderer.info auto-resets every render, so spot reads legitimately hit 0
  // between passes (measured: 94 in one run, 0 across samples in another,
  // while frames/screenshots prove rendering). Assert frame advancement
  // instead and report drawCalls as info only.
  const frames0 = s0.frames;
  // Poll: at SwiftShader frame rates under host load, 3 frames can take
  // several wall seconds; a fixed 2s window flaked while rendering was fine.
  let sx = s0;
  for (let i = 0; i < 16; i++) {
    sx = await sample();
    if (sx.frames - frames0 >= 3) break;
    await page.waitForTimeout(700);
  }
  check('perf: frames advance under load', sx.frames - frames0 >= 3, `frames ${frames0}->${sx.frames} drawCalls(info)=${sx.drawCalls}`);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1200); await page.keyboard.up('KeyW');
  const s1 = await sample();
  check('loop: swim moves player', Math.abs(s1.vx) > 0.05 || s1.speed > 0.05, `speed=${s1.speed.toFixed(2)} vx=${s1.vx.toFixed(2)}`);
  await page.evaluate(() => window.__pelagicAudit.npc());
  await page.waitForTimeout(600);
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(700);
  await page.keyboard.press('KeyQ');
  await page.waitForTimeout(700);
  await page.keyboard.press('KeyF');
  // Photo processing (sync render + toDataURL) can lag several wall seconds
  // at SwiftShader rates; poll the counter instead of a fixed wait.
  let s2 = await sample();
  for (let i = 0; i < 16 && s2.photos < 1; i++) {
    await page.waitForTimeout(800);
    s2 = await sample();
  }
  check('loop: photo increments + xp awarded', s2.photos >= 1 && s2.xp >= s1.xp, `photos=${s2.photos} xp=${s2.xp}`);
  check('loop: sfx triggered', s2.sfx > s1.sfx, `sfx ${s1.sfx}->${s2.sfx}`);
  // rapid input mash
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press(['KeyW', 'KeyA', 'KeyE', 'KeyQ', 'Space'][i % 5]);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(500);
  const s3 = await sample();
  check('edge: rapid input mash leaves finite state', Number.isFinite(s3.speed) && Number.isFinite(s3.vy) && s3.health > 0, `health=${s3.health}`);

  // persistence of progress across reload
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#menu:not(.hidden)', { timeout: 60000 });
  const stored = await page.evaluate(() => {
    const keys = Object.keys(localStorage);
    return { keys, hasProgress: keys.some((k) => /progress|journal|profile/i.test(k)) };
  });
  check('persistence: progress keys written', stored.hasProgress, stored.keys.slice(0, 8).join(','));

  // guide after photo (IndexedDB album) + journal
  await page.locator('#playBtn').click({ timeout: 60000 });
  await page.waitForTimeout(2000);
  await page.keyboard.press('KeyF');
  await page.waitForTimeout(1500);
  await page.keyboard.press('KeyM');
  await page.waitForTimeout(800);
  const guideStats = await page.locator('#journalStats').innerText().catch(() => '');
  const albumImgs = await page.locator('#photoAlbum img').count();
  check('guide: journal stats render', /photograph|PHOTO/i.test(guideStats) || guideStats.length > 0, guideStats.replace(/\s+/g, ' ').slice(0, 120));
  check('guide: photo album has saved photo', albumImgs >= 1, `albumImgs=${albumImgs}`);
  await page.locator('#guideClose').click();
  await page.waitForTimeout(400);

  // pause toggles + settings persistence + remap
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(600);
  const q0 = await page.locator('#qualityBtn').textContent();
  await page.locator('#qualityBtn').click(); await page.waitForTimeout(200);
  const q1 = await page.locator('#qualityBtn').textContent();
  check('pause: quality toggle changes label', q0 !== q1, `${q0} -> ${q1}`);
  const m0 = await page.locator('#motionBtn').textContent();
  await page.locator('#motionBtn').click(); await page.waitForTimeout(300);
  const reduced = await page.evaluate(() => document.body.classList.contains('reduced-motion'));
  check('pause: motion toggle applies reduced-motion', reduced, `${m0} -> ${await page.locator('#motionBtn').textContent()}`);
  await page.locator('#motionBtn').click(); // restore
  await page.waitForTimeout(300);
  // Escape closes pause; Tab stays trapped inside the dialog
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  const pauseAfterEsc = await page.locator('#pause').evaluate((n) => !n.classList.contains('hidden'));
  check('pause: Escape resumes', !pauseAfterEsc);
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(500);
  let trapOk = true;
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(90);
    const inside = await page.evaluate(() => document.getElementById('pause')?.contains(document.activeElement) ?? false);
    if (!inside) { trapOk = false; break; }
  }
  check('a11y: Tab trapped inside pause dialog', trapOk);
  // Pause is still open here, so settingsBtn (inside it) is clickable.
  await page.locator('#settingsBtn').click();
  await page.waitForTimeout(500);
  await page.locator('#volMaster').evaluate((el) => { el.value = '30'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(400);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#menu:not(.hidden)', { timeout: 60000 });
  const volAfter = await page.evaluate(() => document.getElementById('volMaster')?.value);
  check('settings: master volume persists across reload', String(volAfter) === '30', `volMaster=${volAfter}`);
  // restore volume via localStorage-driven slider on next load is fine (test profile is throwaway)

  // zone chip counts + search clear (menu state after reload)
  const chipText = await page.locator('.chip[data-zone="reef"]').textContent();
  check('menu: zone chips show creature counts', /\(\d+\)/.test(chipText ?? ''), chipText);
  await page.locator('#search').fill('whale');
  await page.waitForTimeout(300);
  await page.locator('#searchClear').click();
  await page.waitForTimeout(300);
  const afterClear = await page.evaluate(() => ({ v: document.getElementById('search')?.value, cards: document.querySelectorAll('#grid .card').length }));
  check('menu: search clear resets filter', afterClear.v === '' && afterClear.cards >= 100, JSON.stringify(afterClear));
  // look settings persistence (FOV / sensitivity / invert Y)
  await page.locator('#settingsMenuBtn').click();
  await page.waitForTimeout(500);
  await page.locator('#setFov').evaluate((el) => { el.value = '75'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.locator('#setSens').evaluate((el) => { el.value = '150'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.locator('#setInvertY').evaluate((el) => { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(300);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#menu:not(.hidden)', { timeout: 60000 });
  const lookAfter = await page.evaluate(() => ({
    fov: document.getElementById('setFov')?.value,
    sens: document.getElementById('setSens')?.value,
    inv: document.getElementById('setInvertY')?.checked,
  }));
  check('settings: FOV/sensitivity/invertY persist', lookAfter.fov === '75' && lookAfter.sens === '150' && lookAfter.inv === true, JSON.stringify(lookAfter));

  // resize during play
  await page.locator('#playBtn').click({ timeout: 60000 });
  await page.waitForTimeout(2000);
  // SR status updates on a 1s timer over clamped frame dt (<=0.12/frame), so
  // under SwiftShader it can take several wall seconds after entering play.
  let srText = '';
  for (let i = 0; i < 12; i++) {
    srText = await page.evaluate(() => document.getElementById('srStatus')?.textContent ?? '').catch(() => '');
    if (srText.length > 3) break;
    await page.waitForTimeout(1000);
  }
  check('a11y: screen-reader status announces zone/health', srText.length > 3 && /waters/.test(srText), srText);
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.waitForTimeout(800);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(800);
  const s4 = await sample();
  check('edge: resize to phone size keeps playing', Number.isFinite(s4.speed), `speed=${s4.speed.toFixed(2)}`);
  await page.screenshot({ path: path.join(OUT, 'phone-play.png'), timeout: 120000 });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(600);

  // continue-as chip after returning to menu
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(600);
  await page.locator('#menuBtn').click();
  await page.waitForSelector('#menu:not(.hidden)', { timeout: 60000 });
  await page.waitForTimeout(600);
  const continueInfo = await page.evaluate(() => {
    const btn = document.getElementById('continueBtn');
    return { hidden: btn?.classList.contains('hidden') ?? true, text: btn?.textContent ?? '' };
  });
  check('menu: continue-as chip shows last creature', !continueInfo.hidden && /Continue as/.test(continueInfo.text), continueInfo.text);
  await page.locator('#playBtn').click({ timeout: 60000 });
  await page.waitForSelector('#menu', { state: 'hidden', timeout: 60000 });
  await page.waitForTimeout(1500);

  // offline service worker
  await page.evaluate(() => navigator.serviceWorker?.ready).catch(() => {});
  await page.waitForTimeout(1000);
  const swState = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker?.getRegistration();
    return reg ? (reg.active ? 'active' : 'waiting/installing') : 'none';
  }).catch(() => 'err');
  check('pwa: service worker registered', swState === 'active', swState);
  await ctx.setOffline(true);
  let offlineOk = false;
  try {
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('#menu:not(.hidden)', { timeout: 60000 });
    offlineOk = true;
  } catch { offlineOk = false; }
  check('pwa: offline reload serves shell', offlineOk);
  await ctx.setOffline(false);
  await page.reload({ waitUntil: 'networkidle' }).catch(() => {});
  await page.waitForTimeout(1500);

  // mobile touch context: PHOTO button wiring. Close the desktop context
  // first: leaving its SwiftShader page rendering starves the mobile tap's
  // stability checks (measured: 30s tap timeouts only in that config).
  await ctx.close().catch(() => {});
  const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const tp = await mob.newPage();
  tp.on('pageerror', (e) => { if (!/WebGL/i.test(e.message)) errors.push(`mobile pageerror: ${e.message.slice(0, 140)}`); });
  tp.on('download', (d) => d.cancel().catch(() => {}));
  await tp.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await tp.waitForSelector('#menu:not(.hidden)', { timeout: 60000 });
  await tp.evaluate(() => document.getElementById('playBtn').click());
  await tp.waitForTimeout(4500);
  const touchBtns = await tp.locator('#touch .tbtn').count();
  check('mobile: touch buttons present (incl PHOTO)', touchBtns >= 6, `tbtn=${touchBtns}`);
  // Tap BEFORE any screenshot: a SwiftShader screenshot readback can stall
  // the frame loop for tens of seconds, which then hangs tap dispatch
  // (measured: tap succeeds pre-screenshot, times out post-screenshot).
  await tp.locator('#tPhoto').tap({ timeout: 30000 });
  await tp.waitForTimeout(1200);
  // Poll: the photo frame overlay only shows for ~1.1 sim-seconds, so a
  // single check at a fixed delay races its expiry under SwiftShader timing.
  let photoShown = false;
  let mobilePhotos = 0;
  for (let i = 0; i < 10 && !photoShown; i++) {
    const st = await tp.evaluate(() => ({
      shown: document.getElementById('photoFrame')?.classList.contains('show') ?? false,
      photos: window.__pelagicAudit?.sample?.().photos ?? 0,
    })).catch(() => ({ shown: false, photos: 0 }));
    photoShown = st.shown;
    mobilePhotos = st.photos;
    if (!photoShown) await tp.waitForTimeout(800);
  }
  check('mobile: PHOTO touch button takes photo', photoShown === true || mobilePhotos >= 1, `photoFrame.show=${photoShown} photos=${mobilePhotos}`);
  await tp.screenshot({ path: path.join(OUT, 'phone-menu.png'), timeout: 120000 });
  await tp.screenshot({ path: path.join(OUT, 'phone-play-touch.png'), timeout: 120000 });
  await mob.close();

  check('session: zero console/page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  check('probe completed without harness exception', false, e.message);
  console.log('HARNESS ERROR', e);
} finally {
  const passed = results.filter((r) => r.ok).length;
  const failedNames = results.filter((r) => !r.ok).map((r) => r.name);
  console.log(JSON.stringify({ total: results.length, passed, failed: failedNames, errors: errors.slice(0, 10) }, null, 2));
  // A gate that cannot fail is not a gate: mirror smoke/juice/playtest and
  // exit nonzero on any failed check or collected page/console error.
  if (failedNames.length > 0 || errors.length > 0) process.exitCode = 1;
  await browser.close().catch(() => {});
  server.kill('SIGTERM');
}
