import * as THREE from 'three';
import catalogJson from './data/creatures.json';
import scalesJson from './data/scales.json';
import gameplayJson from './data/gameplay.json';
import type { Catalog, CreatureDef, GameplayTuning, Scales, Zone } from './data/types';
import { AudioEngine } from './core/audio';
import { Achievements } from './core/achievements';
import { desktop } from './core/desktop';
import { crazyGameplayStart, crazyGameplayStop, crazyLikely, crazyMuted, initCrazyGames, onCrazyMute, requestMidgameAd, requestRewardedAd } from './core/crazygames';
import { readCloudSave, writeCloudSave } from './core/cloud';
import { Input, type InputFrame } from './core/input';
import { Disposables } from './core/lifecycle';
import { debugFlags } from './core/debug';
import { Rng, dailyWorldSeed, hashString } from './core/rng';
import { click as tikClick, init as initTiks, mute as tikMute, pop as tikPop, setVolume as setTiksVolume, success as tikSuccess, unmute as tikUnmute } from '@rexa-developer/tiks';
import { playMotif, setMotifsMuted, setMotifsVolume, unlockMotifs } from './core/motifs';
import { Telemetry } from './core/telemetry';
import { BIOLOGY, bioFeedback, bondGrowthBonus, electroreceptionRange, filterSpeedGate, senseBonus, triggeredBio } from './game/biology';
import { auditSprites } from './game/auditor';
import { auditCreatureRig, buildCreature, setCreatureSpriteMode } from './game/creature';
import { deletePhoto, listPhotos, listProgress, loadMutedPref, loadOffspring, loadProfile, loadProgress, saveMutedPref, saveOffspring, savePhoto, saveProfile, saveProgress } from './core/persistence';
import { loadLangPref, saveLangPref, translate, type Lang } from './core/i18n';
import gsap from 'gsap';
import confetti from 'canvas-confetti';
import { actionLabels, bindKey, getKeyMap, keyLabel, type GameAction } from './core/keymap';
import { JournalSchema, StringArraySchema } from './core/validation';
import { Ecosystem } from './game/ecosystem';
import { Hud } from './game/hud';
import type { HudState } from './game/hud';
import { OceanWorld } from './game/world';
import { Player } from './game/player';
import { PostFx } from './game/postfx';
import { OceanEffects, type EffectKind } from './game/effects';
import type { FoodTarget } from './game/player';
import { Interface, type JournalStats } from './ui/menu';
import { clamp, clamp01, damp, lerp } from './util/math';

const catalog = catalogJson as unknown as Catalog;
const scales = scalesJson as unknown as Scales;
const tune = gameplayJson as GameplayTuning;
const cloudSave = readCloudSave();
const cloudProfileXp = cloudSave?.profileXp ?? 0;
let cloudRestoreDone = false;
let cloudRestorePromise: Promise<void> | null = null;
const cloudWriteLocal = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    void 0;
  }
};
if (cloudSave?.discovered.length) cloudWriteLocal('pelagic-discovered', JSON.stringify(cloudSave.discovered));
if (cloudSave?.explored.length) cloudWriteLocal('pelagic-explored', JSON.stringify(cloudSave.explored));
if (cloudSave?.journal && typeof cloudSave.journal === 'object') cloudWriteLocal('pelagic-journal', JSON.stringify(cloudSave.journal));
if (cloudSave?.achievements.length) cloudWriteLocal('pelagic-achievements', JSON.stringify(cloudSave.achievements));
if (cloudSave?.bodies.length) cloudWriteLocal('pelagic-bodies', JSON.stringify(cloudSave.bodies));
if (cloudSave && Object.keys(cloudSave.volumes).length) cloudWriteLocal('pelagic-volumes', JSON.stringify(cloudSave.volumes));
for (const [key, value] of Object.entries(cloudSave?.settings ?? {})) {
  cloudWriteLocal(key === 'art' ? 'pelagic-art-mode' : `pelagic-${key}`, value);
}

type State = 'menu' | 'playing' | 'paused' | 'guide';

const gameCanvas = document.getElementById('game') as HTMLCanvasElement;
const hudCanvas = document.getElementById('hud') as HTMLCanvasElement;
const touchUi = document.getElementById('touch') as HTMLElement;
const guideBtn = document.getElementById('guideBtn') as HTMLButtonElement;
const pauseBtn = document.getElementById('pauseBtn') as HTMLButtonElement;
const muteBtn = document.getElementById('muteBtn') as HTMLButtonElement;
const qualityBtn = document.getElementById('qualityBtn') as HTMLButtonElement;
const motionBtn = document.getElementById('motionBtn') as HTMLButtonElement;
const tideBtn = document.getElementById('tideBtn') as HTMLButtonElement;
const msgBtn = document.getElementById('msgBtn') as HTMLButtonElement;
const hudBtn = document.getElementById('hudBtn') as HTMLButtonElement;
const keyConfig = document.getElementById('keyConfig') as HTMLElement;
const depthBtn = document.getElementById('tDepth') as HTMLButtonElement;
const settingsOverlay = document.getElementById('settings') as HTMLElement;
const settingsBtn = document.getElementById('settingsBtn') as HTMLButtonElement;
const settingsMenuBtn = document.getElementById('settingsMenuBtn') as HTMLButtonElement;
const settingsClose = document.getElementById('settingsClose') as HTMLButtonElement;
const settingsMotionBtn = document.getElementById('settingsMotionBtn') as HTMLButtonElement;
const spriteModeBtn = document.getElementById('spriteModeBtn') as HTMLButtonElement;
const settingsQuality = document.getElementById('settingsQuality') as HTMLSelectElement;
const settingsMessages = document.getElementById('settingsMessages') as HTMLSelectElement;
const settingsHud = document.getElementById('settingsHud') as HTMLSelectElement;
const fullscreenBtn = document.getElementById('fullscreenBtn') as HTMLButtonElement;
const cloudStatus = document.getElementById('cloudStatus') as HTMLElement;
const volMaster = document.getElementById('volMaster') as HTMLInputElement;
const volMusic = document.getElementById('volMusic') as HTMLInputElement;
const volSfx = document.getElementById('volSfx') as HTMLInputElement;
const setFov = document.getElementById('setFov') as HTMLInputElement;
const setSens = document.getElementById('setSens') as HTMLInputElement;
const setInvertY = document.getElementById('setInvertY') as HTMLInputElement;
const srStatus = document.getElementById('srStatus') as HTMLElement;
const ctxLost = document.getElementById('ctxLost') as HTMLElement;
const ctxReloadBtn = document.getElementById('ctxReloadBtn') as HTMLButtonElement;
const pauseCreature = document.getElementById('pauseCreature') as HTMLElement;
const coopBtn = document.getElementById('coopBtn') as HTMLButtonElement;
const rewardBtn = document.getElementById('rewardBtn') as HTMLButtonElement;
const resetSettingsBtn = document.getElementById('resetSettingsBtn') as HTMLButtonElement;
const endingOverlay = document.getElementById('ending') as HTMLElement;
const endingStatsEl = document.getElementById('endingStats') as HTMLElement;
const endingClose = document.getElementById('endingClose') as HTMLButtonElement;
const atlasTravel = document.getElementById('atlasTravel') as HTMLElement;
const exportSaveBtn = document.getElementById('exportSaveBtn') as HTMLButtonElement;
const importSaveInput = document.getElementById('importSaveInput') as HTMLInputElement;
const setLang = document.getElementById('setLang') as HTMLSelectElement;
const atlas = document.getElementById('atlas') as HTMLElement;
const atlasCanvas = document.getElementById('atlasCanvas') as HTMLCanvasElement;
const atlasOpen = document.getElementById('atlasOpen') as HTMLButtonElement;
const atlasClose = document.getElementById('atlasClose') as HTMLButtonElement;
const onboarding = document.getElementById('onboarding') as HTMLElement;
const onboardStart = document.getElementById('onbStart') as HTMLButtonElement;
const onboardDont = document.getElementById('onbDont') as HTMLInputElement;
if (window.matchMedia('(hover: none) and (pointer: coarse)').matches) {
  // Onboarding wording for touch players (same row order as index.html).
  const touchHints = ['Left touch stick · drag the water to look', 'Drag the water to look around', 'Touch SWIM', 'Touch EAT', 'Touch CALL', 'Touch BOND', 'Touch PHOTO', 'Top-right buttons'];
  const hintSpans = document.querySelectorAll('#onboarding .onb-grid > div span');
  hintSpans.forEach((span, index) => {
    const text = touchHints[index];
    if (text) span.textContent = text;
  });
}
let pendingKey: GameAction | null = null;
let quality: 'high' | 'low' | 'auto' = 'high';
try {
  const savedQuality = localStorage.getItem('pelagic-quality');
  if (savedQuality === 'low' || savedQuality === 'auto') quality = savedQuality;
} catch {
  void 0;
}
const qualityLabel = (): string => `Quality: ${quality === 'high' ? 'High' : quality === 'low' ? 'Low' : 'Auto'}`;
qualityBtn.textContent = qualityLabel();
// Default to the animated 3D mesh rigs (solid, whole, moving in 3D).
// Pixel sprites remain available via the Art toggle ('sprites' in storage)
// and are themselves animated (bob/waggle) and opaque.
let spriteArt = false;
try {
  spriteArt = localStorage.getItem('pelagic-art-mode') === 'sprites';
} catch {
  void 0;
}
setCreatureSpriteMode(spriteArt);
spriteModeBtn.textContent = spriteArt ? 'Art: Sprites' : 'Art: Meshes';
const stickZone = document.querySelector('.stick-zone') as HTMLElement;
const knob = document.getElementById('knob') as HTMLElement;
const photoFrame = document.getElementById('photoFrame') as HTMLElement;
const respawnFade = document.getElementById('respawnFade') as HTMLElement;
let respawnFadeTimer = 0;
let photoFrameTimer = 0;
let fineShotCooldown = 0;
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let reduceMotion = motionQuery.matches;
if (cloudSave?.settings?.motion === 'calm') reduceMotion = true;
else if (cloudSave?.settings?.motion === 'full') reduceMotion = false;
if (reduceMotion) document.body.classList.add('reduced-motion');

let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: gameCanvas, antialias: true, powerPreference: 'high-performance' });
} catch {
  const boot = document.getElementById('boot');
  if (boot) boot.textContent = 'This little ocean needs WebGL. Please enable hardware acceleration.';
  throw new Error('WebGL unavailable');
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 800);
const emptyScene = new THREE.Scene();
const cameraTarget = new THREE.Vector3();
const desiredCamera = new THREE.Vector3();
const cameraAnchor = new THREE.Vector3();
const viewFrustum = new THREE.Frustum();
const viewMatrix = new THREE.Matrix4();
let cameraYaw = 0;
const disposables = new Disposables();
const telemetry = new Telemetry(renderer, debugFlags.has('perf'));
const hud = new Hud(hudCanvas);
hud.reducedMotion = reduceMotion;
motionBtn.textContent = `Motion: ${reduceMotion ? 'Calm' : 'Full'}`;
disposables.listen(motionQuery, 'change', ((event: MediaQueryListEvent) => {
  reduceMotion = event.matches;
  document.body.classList.toggle('reduced-motion', reduceMotion);
  hud.reducedMotion = reduceMotion;
  const label = `Motion: ${reduceMotion ? 'Calm' : 'Full'}`;
  motionBtn.textContent = label;
  settingsMotionBtn.textContent = label;
}) as EventListener);
function toggleMotion(): void {
  reduceMotion = !reduceMotion;
  document.body.classList.toggle('reduced-motion', reduceMotion);
  hud.reducedMotion = reduceMotion;
  const label = `Motion: ${reduceMotion ? 'Calm' : 'Full'}`;
  motionBtn.textContent = label;
  settingsMotionBtn.textContent = label;
  try {
    localStorage.setItem('pelagic-motion', reduceMotion ? 'calm' : 'full');
  } catch {
    void 0;
  }
  syncCloud();
  showToast(reduceMotion ? 'Gentler motion' : 'Full motion');
}

disposables.listen(motionBtn, 'click', (() => toggleMotion()) as EventListener);
const audio = new AudioEngine(scales);
void initCrazyGames().then(() => {
  if (crazyMuted()) audio.setMuted(true);
});
onCrazyMute((muted) => {
  if (muted) {
    audio.setMuted(true);
    tikMute();
  } else if (audio.isMuted) {
    audio.setMuted(false);
    tikUnmute();
  }
  setMotifsMuted(audio.isMuted);
  muteBtn.textContent = audio.isMuted ? '♪̸' : '♫';
  muteBtn.setAttribute('aria-label', audio.isMuted ? 'Unmute sound' : 'Mute sound');
});
const input = new Input(gameCanvas, stickZone, knob, touchUi, {
  boost: document.getElementById('tBoost') as HTMLElement,
  eat: document.getElementById('tFeed') as HTMLElement,
  ability: document.getElementById('tAbility') as HTMLElement,
  bond: document.getElementById('tBond') as HTMLElement,
  photo: document.getElementById('tPhoto') as HTMLElement,
});
disposables.listen(depthBtn, 'click', (() => {
  const enabled = !input.isDepthMode;
  input.setDepthMode(enabled);
  depthBtn.classList.toggle('on', enabled);
  showToast(enabled ? 'Depth stick · up and down' : 'Swim stick · forward and back');
  audio.ui();
}) as EventListener);

let state: State = 'menu';
let world: OceanWorld | null = null;
let player: Player | null = null;
let ecosystem: Ecosystem | null = null;
let postfx: PostFx | null = null;
let effects: OceanEffects | null = null;
let activeDef: CreatureDef = catalog.creatures[0];
let elapsed = 0;
let lastFrame = performance.now();
let fps = 60;

let photoCount = 0;
let lastAbility = '';
let abilityHeld = false;
let abilityPresses = 0;
let bondTimer = 0;
let ambientTimer = 5;
const ambienceRng = new Rng(0xa11ce7);
const eventRng = new Rng(0x71de77);
let tideTimer = 55;
let activeEvent = '';
let eventTimer = 0;
let lastZone: Zone = 'reef';
let totalPlaySeconds = 0;
let tutorialStep = 0;
let tutorialTimer = 5;
const TUTORIAL_HINTS = [
  'Swim with WASD or the left stick · drag to look',
  'Burst with Shift or the SWIM button',
  'Eat what your diet allows with E or EAT',
  'Use your species gift with Q or CALL',
  'Open the field guide with M or the book button',
];
let tutorialBase = { x: 0, z: 0, boosts: 0, meals: 0, bios: 0, abilityPresses: 0 };
let coopEnabled = false;
try {
  coopEnabled = localStorage.getItem('pelagic-coop') === '1';
} catch {
  void 0;
}
let p2Rig: ReturnType<typeof buildCreature> | null = null;
const p2Position = new THREE.Vector3();
const p2Vel = new THREE.Vector3();
let p2Yaw = 0;
let p2BondPrev = false;
let adPrevMuted = false;
const OFFSPRING_NAMES = ['Pebble', 'Bubbles', 'Kelpie', 'Marina', 'Coral', 'Sandy', 'Lagoon', 'Sunny', 'Drift', 'Wren'];
let endingSeen = false;
try {
  endingSeen = localStorage.getItem('pelagic-ending-seen') === '1';
} catch {
  void 0;
}
interface DailyState {
  date: string;
  defId: string;
  depthTarget: number;
  doneTasks: string[];
  baseMeals: number;
  basePhotos: number;
  baseDiscovered: number;
  complete: boolean;
}
let dailyState: DailyState | null = null;
let dailyActive = false;
let tutorialDone = false;
let disposed = false;
let rafHandle = 0;
let hitstop = 0;
let lastImpactAt = -Infinity;
let shake = 0;
let injectedFrame: Partial<InputFrame> | null = null;
let injectedFrames = 0;
let auditMode = false;
let lastBoost = false;
let prevGrowthLevel = 0;
let boostPulses = 0;
let thrustPulses = 0;
let photoCountTotal = 0;
type MessageMode = 'full' | 'quiet' | 'off';
let messageMode: MessageMode = 'quiet';
let lastToastAt = 0;
let hudMode: 'minimal' | 'full' = 'minimal';
try {
  if (localStorage.getItem('pelagic-hud') === 'full') hudMode = 'full';
} catch {
  void 0;
}
hud.mode = hudMode;
hudBtn.textContent = `HUD: ${hudMode === 'full' ? 'Full' : 'Minimal'}`;
try {
  const savedMode = localStorage.getItem('pelagic-messages');
  if (savedMode === 'full' || savedMode === 'off') messageMode = savedMode;
} catch {
  void 0;
}
const messageLabel = (): string => `Messages: ${messageMode === 'full' ? 'Full' : messageMode === 'quiet' ? 'Quiet' : 'Off'}`;
msgBtn.textContent = messageLabel();

function applyMessageMode(mode: 'full' | 'quiet' | 'off'): void {
  messageMode = mode;
  msgBtn.textContent = messageLabel();
  settingsMessages.value = mode;
  try {
    localStorage.setItem('pelagic-messages', mode);
  } catch {
    void 0;
  }
  syncCloud();
}

function applyHudMode(mode: 'minimal' | 'full'): void {
  hudMode = mode;
  hud.mode = mode;
  hudBtn.textContent = `HUD: ${mode === 'full' ? 'Full' : 'Minimal'}`;
  settingsHud.value = mode;
  try {
    localStorage.setItem('pelagic-hud', mode);
  } catch {
    void 0;
  }
  syncCloud();
}
let lastThrust = false;
let frameCount = 0;
let profileXp = cloudProfileXp;
let profileReady = false;
let saveTimer = 0;
let simAccumulator = 0;
let saveExplained = false;
void loadProfile().then((profile) => {
  profileXp = Math.max(profileXp, profile.xp);
  profileReady = true;
}).catch(() => { profileReady = true; });
const explored = new Set<string>();
let exploreTimer = 0;
try {
  const savedExplored = localStorage.getItem('pelagic-explored');
  if (savedExplored) {
    const parsed: unknown = JSON.parse(savedExplored);
    if (Array.isArray(parsed)) for (const value of parsed) if (typeof value === 'string') explored.add(value);
  }
} catch {
  void 0;
}

function celebrate(count = 60): void {
  if (reduceMotion || auditMode) return;
  void confetti({
    particleCount: count,
    spread: 68,
    startVelocity: 28,
    gravity: 0.9,
    scalar: 0.7,
    ticks: 120,
    origin: { y: 0.72 },
    colors: ['#8fd9c4', '#f3d999', '#ef9a87', '#f6f1e2'],
    disableForReducedMotion: true,
  });
}

function impact(duration: number, trauma: number): void {
  const now = performance.now();
  if (now - lastImpactAt > 90) {
    hitstop = Math.max(hitstop, duration);
    lastImpactAt = now;
  }
  shake = Math.min(tune.feel.shakeMax, Math.max(shake, trauma));
}
let oxygenWarned = false;
let sparkleTimer = 0;
let surfaced = false;
let calmMode = false;
const milestones = new Set<number>();
try {
  tutorialDone = localStorage.getItem('pelagic-tutorial') === 'done';
} catch {
  void 0;
}

function loadJournal(): JournalStats {
  const blank: JournalStats = { meals: 0, bonds: 0, duels: 0, escapes: 0, photographs: 0, deepest: 0, minutes: 0, habitats: [], bestDepth: {}, encounters: {} };
  try {
    const saved = localStorage.getItem('pelagic-journal');
    if (!saved) return blank;
    const data: unknown = JSON.parse(saved);
    const parsed = JournalSchema.safeParse(data);
    if (parsed.success) {
      blank.meals = Math.max(0, parsed.data.meals);
      blank.bonds = Math.max(0, parsed.data.bonds);
      blank.photographs = Math.max(0, parsed.data.photographs);
      blank.deepest = Math.max(0, parsed.data.deepest);
      blank.minutes = Math.max(0, parsed.data.minutes);
    }
    const values = typeof data === 'object' && data !== null ? data as Record<string, unknown> : {};
    if (typeof values.duels === 'number' && Number.isFinite(values.duels)) blank.duels = Math.max(0, values.duels);
    if (typeof values.escapes === 'number' && Number.isFinite(values.escapes)) blank.escapes = Math.max(0, values.escapes);
    const zones = StringArraySchema.safeParse(values.habitats);
    if (zones.success) blank.habitats = zones.data;
    if (typeof values.bestDepth === 'object' && values.bestDepth !== null) {
      for (const [key, value] of Object.entries(values.bestDepth)) {
        if (typeof value === 'number' && Number.isFinite(value)) blank.bestDepth[key] = value;
      }
    }
    if (typeof values.encounters === 'object' && values.encounters !== null) {
      for (const [key, value] of Object.entries(values.encounters)) {
        if (typeof value === 'number' && Number.isFinite(value)) blank.encounters[key] = value;
      }
    }
  } catch {
    void 0;
  }
  return blank;
}

const journal = loadJournal();
totalPlaySeconds = journal.minutes * 60;

function rumble(strong: number, weak: number, duration: number): void {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const pad of pads) {
    if (!pad) continue;
    const actuator = (pad as Gamepad & { vibrationActuator?: { playEffect?: (type: string, params: Record<string, number>) => Promise<unknown> } }).vibrationActuator;
    void actuator?.playEffect?.('dual-rumble', { duration, strongMagnitude: strong, weakMagnitude: weak });
  }
}

function toggleMute(): void {
  if (crazyMuted()) {
    audio.setMuted(true);
    showToast('Sound is muted by CrazyGames');
    return;
  }
  audio.setMuted(!audio.isMuted);
  setMotifsMuted(audio.isMuted);
  saveMutedPref(audio.isMuted);
  if (audio.isMuted) tikMute();
  else tikUnmute();
  muteBtn.textContent = audio.isMuted ? '♪̸' : '♫';
  muteBtn.setAttribute('aria-label', audio.isMuted ? 'Unmute sound' : 'Mute sound');
  showToast(audio.isMuted ? 'Sound resting' : 'Sound returning');
}

let journalSaveWarned = false;
function saveJournal(): void {
  try {
    localStorage.setItem('pelagic-journal', JSON.stringify(journal));
  } catch (error) {
    if (!journalSaveWarned) {
      journalSaveWarned = true;
      console.warn('[pelagic-save] journal save failed', error);
    }
  }
  syncCloud();
}
const cameraZoom = { value: 12 };
let renderCount = 0;
let tiksReady = false;

function initSoundLayers(): void {
  if (tiksReady) return;
  tiksReady = true;
  initTiks({ theme: 'soft', volume: volumes.sfx * 0.3, respectReducedMotion: true, muted: crazyMuted() });
  setTiksVolume(volumes.sfx * volumes.master);
}
let lastRender = 0;
let contextLost = false;
let softwareRenderer = false;
let hudThrottle = 1;
let srTimer = 0;
let srSignature = '';

const gl = renderer.getContext();
const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
if (debugInfo) {
  const name = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '');
  softwareRenderer = /swiftshader|llvmpipe|software/i.test(name);
}
if (/HeadlessChrome|HeadlessShell/i.test(navigator.userAgent)) softwareRenderer = true;
if (softwareRenderer) renderer.setPixelRatio(1);
disposables.listen(gameCanvas, 'webglcontextlost', ((event: Event) => {
  event.preventDefault();
  contextLost = true;
  ctxLost.classList.remove('hidden');
}) as EventListener);
disposables.listen(gameCanvas, 'webglcontextrestored', (() => {
  contextLost = false;
  ctxLost.classList.add('hidden');
}) as EventListener);
disposables.listen(ctxReloadBtn, 'click', (() => {
  window.location.reload();
}) as EventListener);

const ui = new Interface(catalog, {
  onPlay(def) {
    audio.start();
    audio.ui();
    initSoundLayers();
    unlockMotifs(def.zone);
    tikSuccess();
    void beginGame(def);
  },
  onResume() {
    resume();
  },
  onMenu() {
    // Midgame ad break on the way back to menu (CrazyGames SDK only; the
    // wrapper throttles to one per 3 minutes and no-ops without the SDK).
    // Game is already paused here; audio mutes during the ad and restores.
    const shown = requestMidgameAd({
      started: () => {
        adPrevMuted = audio.isMuted;
        audio.setMuted(true);
      },
      finished: () => {
        if (!adPrevMuted) audio.setMuted(false);
        toMenu();
      },
    });
    if (!shown) toMenu();
  },
  onToggleGuide() {
    if (state === 'playing') pause(true);
    else if (state === 'guide') closeGuide();
  },
  onSound() {
    audio.start();
    audio.ui();
    initSoundLayers();
    tikClick();
  },
  onGuideComplete() {
    audio.discover();
    celebrate(120);
    showToast('The whole sea is in your book · a lifetime of wonder', true);
  },
  onDaily() {
    startDaily();
  },
  onDeletePhoto(id: number) {
    void deletePhoto(id)
      .then(() => refreshAlbum())
      .catch((error: unknown) => console.warn('[pelagic-save] photo delete failed', error));
  },
});
ui.setJournal(journal);

const achievements = new Achievements((achievement) => {
  showToast(`Achievement · ${achievement.name}`, true);
  celebrate(60);
  syncCloud();
});
void achievements.load().then(() => ui.setAchievements(achievements.list()));
const playedBodies = new Set<string>();
try {
  const stored = JSON.parse(localStorage.getItem('pelagic-bodies') ?? '[]') as unknown;
  if (Array.isArray(stored)) for (const body of stored) if (typeof body === 'string') playedBodies.add(body);
} catch {
  void 0;
}

function trackBody(body: string): void {
  if (playedBodies.has(body)) return;
  playedBodies.add(body);
  try {
    localStorage.setItem('pelagic-bodies', JSON.stringify([...playedBodies]));
  } catch {
    void 0;
  }
  if (playedBodies.size >= 10) void achievements.unlock('many-forms');
}

function resize(): void {
  const width = window.innerWidth;
  const height = window.innerHeight;
  renderer.setPixelRatio(softwareRenderer || quality === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  hud.resize(width, height, Math.min(window.devicePixelRatio || 1, 1.75));
  postfx?.setSize(width, height);
}
disposables.listen(window, 'resize', (() => resize()) as EventListener);
resize();

function applyDprLevel(level: number): void {
  if (quality !== 'auto' || softwareRenderer) return;
  const scale = [1, 0.85, 0.72, 0.58][Math.max(0, Math.min(3, level))];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75) * scale);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
}

function setQuality(level: 'high' | 'low' | 'auto'): void {
  quality = level;
  qualityBtn.textContent = qualityLabel();
  try {
    localStorage.setItem('pelagic-quality', level);
  } catch {
    void 0;
  }
  telemetry.quality.pin(level === 'low' ? 3 : 0);
  postfx?.dispose();
  postfx = null;
  effects?.dispose();
  effects = null;
  if (world && (level !== 'low' || debugFlags.has('forcefx')) && !softwareRenderer) {
    postfx = new PostFx(renderer, world.scene, camera);
    effects = new OceanEffects(world.scene);
  }
  applyDprLevel(0);
  resize();
  syncCloud();
}

disposables.listen(document, 'visibilitychange', (() => {
  if (document.hidden && state === 'playing') pause();
}) as EventListener);

disposables.listen(msgBtn, 'click', (() => {
  applyMessageMode(messageMode === 'full' ? 'quiet' : messageMode === 'quiet' ? 'off' : 'full');
  audio.ui();
}) as EventListener);

disposables.listen(hudBtn, 'click', (() => {
  applyHudMode(hudMode === 'minimal' ? 'full' : 'minimal');
  audio.ui();
}) as EventListener);

const volumes = { master: 1, music: 1, sfx: 1 };
try {
  const saved = JSON.parse(localStorage.getItem('pelagic-volumes') ?? 'null') as unknown;
  if (saved && typeof saved === 'object') {
    const record = saved as Record<string, unknown>;
    for (const key of ['master', 'music', 'sfx'] as const) {
      const value = record[key];
      if (typeof value === 'number' && Number.isFinite(value)) volumes[key] = clamp(value, 0, 1);
    }
  }
} catch {
  void 0;
}
volMaster.value = String(Math.round(volumes.master * 100));
volMusic.value = String(Math.round(volumes.music * 100));
volSfx.value = String(Math.round(volumes.sfx * 100));
audio.setVolumes(volumes.master, volumes.music, volumes.sfx);
setMotifsVolume(volumes.music * volumes.master);
setTiksVolume(volumes.sfx * volumes.master);
settingsMotionBtn.textContent = `Motion: ${reduceMotion ? 'Calm' : 'Full'}`;
settingsQuality.value = quality;
settingsMessages.value = messageMode;
settingsHud.value = hudMode;
// Camera/look preferences (FOV 50-80, sensitivity 50-200%, invert Y), persisted.
try {
  const savedFov = Number(localStorage.getItem('pelagic-fov'));
  if (Number.isFinite(savedFov) && savedFov >= 50 && savedFov <= 80) {
    camera.fov = savedFov;
    camera.updateProjectionMatrix();
  }
  setFov.value = String(Math.round(camera.fov));
  const savedSens = Number(localStorage.getItem('pelagic-sens'));
  if (Number.isFinite(savedSens) && savedSens >= 50 && savedSens <= 200) {
    input.lookSensitivity = savedSens / 100;
    setSens.value = String(savedSens);
  }
  if (localStorage.getItem('pelagic-invertY') === '1') {
    input.invertY = true;
    setInvertY.checked = true;
  }
} catch {
  void 0;
}
if (loadMutedPref()) {
  audio.setMuted(true);
  setMotifsMuted(true);
  muteBtn.textContent = '♪̸';
  muteBtn.setAttribute('aria-label', 'Unmute sound');
}
const bridge = desktop();
let fullscreenEnabled = bridge ? bridge.getFullscreenSync() : Boolean(document.fullscreenElement);
if (crazyLikely()) fullscreenBtn.classList.add('hidden');
applyFullscreenLabel();
cloudStatus.textContent = bridge
  ? bridge.isSteam ? 'Steam Cloud connected · progress and achievements sync automatically.' : 'Desktop save layer connected.'
  : 'Progress is saved in this browser.';

async function syncCloud(): Promise<void> {
  if (cloudRestorePromise && !cloudRestoreDone) await cloudRestorePromise;
  const [records, album] = await Promise.all([
    listProgress().catch(() => []),
    listPhotos(9).catch(() => []),
  ]);
  writeCloudSave({
    profileXp,
    discovered: ui.discoveredIds,
    explored: [...explored],
    journal,
    achievements: achievements.list().filter((item) => item.unlocked).map((item) => item.id),
    bodies: [...playedBodies],
    volumes: { ...volumes },
    settings: { quality, hud: hudMode, messages: messageMode, motion: reduceMotion ? 'calm' : 'full', art: spriteArt ? 'sprites' : 'meshes' },
    profile: player?.save(),
    progress: records.map((record) => ({ id: record.id, growth: record.growth, growthLevel: record.growthLevel, xp: record.xp })),
    photos: album.map((photo) => ({ creature: photo.creature, data: photo.data })),
  });
}

async function restoreCloudRecords(): Promise<void> {
  for (const record of cloudSave?.progress ?? []) {
    const existing = await loadProgress(record.id).catch(() => undefined);
    if (!existing || existing.xp < record.xp || existing.growth < record.growth) {
      await saveProgress(record.id, record.growth, record.growthLevel, record.xp).catch(() => undefined);
    }
  }
  const album = await listPhotos(9).catch(() => []);
  if (album.length === 0) {
    for (const photo of cloudSave?.photos ?? []) await savePhoto(photo.creature, photo.data).catch((error: unknown) => console.warn('[pelagic-save] cloud photo restore failed', error));
  }
}

cloudRestorePromise = restoreCloudRecords().then(() => {
  cloudRestoreDone = true;
}).catch(() => {
  cloudRestoreDone = true;
});

function persistVolumes(): void {
  volumes.master = Number(volMaster.value) / 100;
  volumes.music = Number(volMusic.value) / 100;
  volumes.sfx = Number(volSfx.value) / 100;
  audio.setVolumes(volumes.master, volumes.music, volumes.sfx);
  setMotifsVolume(volumes.music * volumes.master);
  setTiksVolume(volumes.sfx * volumes.master);
  try {
    localStorage.setItem('pelagic-volumes', JSON.stringify(volumes));
  } catch {
    void 0;
  }
  syncCloud();
}

function openSettings(): void {
  settingsOverlay.classList.remove('hidden');
  settingsQuality.value = quality;
  settingsMessages.value = messageMode;
  settingsHud.value = hudMode;
  settingsMotionBtn.textContent = `Motion: ${reduceMotion ? 'Calm' : 'Full'}`;
  audio.ui();
}

function closeSettings(): void {
  settingsOverlay.classList.add('hidden');
}

function applyFullscreenLabel(): void {
  fullscreenBtn.textContent = fullscreenEnabled ? 'Windowed' : 'Fullscreen';
}

function toggleFullscreen(): void {
  if (crazyLikely()) return;
  const enable = !fullscreenEnabled;
  if (bridge) {
    bridge.fullscreen(enable);
    return;
  }
  if (enable) void document.documentElement.requestFullscreen().catch(() => undefined);
  else void document.exitFullscreen().catch(() => undefined);
}

bridge?.onFullscreenChange((enabled) => {
  fullscreenEnabled = enabled;
  applyFullscreenLabel();
});

for (const slider of [volMaster, volMusic, volSfx]) disposables.listen(slider, 'input', (() => persistVolumes()) as EventListener);
disposables.listen(setFov, 'input', (() => {
  const value = clamp(Number(setFov.value) || 62, 50, 80);
  camera.fov = value;
  camera.updateProjectionMatrix();
  try { localStorage.setItem('pelagic-fov', String(Math.round(value))); } catch { void 0; }
}) as EventListener);
disposables.listen(setSens, 'input', (() => {
  const value = clamp(Number(setSens.value) || 100, 50, 200);
  input.lookSensitivity = value / 100;
  try { localStorage.setItem('pelagic-sens', String(Math.round(value))); } catch { void 0; }
}) as EventListener);
disposables.listen(setInvertY, 'change', (() => {
  input.invertY = setInvertY.checked;
  try { localStorage.setItem('pelagic-invertY', setInvertY.checked ? '1' : '0'); } catch { void 0; }
}) as EventListener);
function setCoopEnabled(enabled: boolean): void {
  coopEnabled = enabled;
  input.coopEnabled = enabled;
  coopBtn.textContent = enabled ? 'Co-op: On' : 'Co-op: Off';
  coopBtn.setAttribute('aria-pressed', String(enabled));
  try { localStorage.setItem('pelagic-coop', enabled ? '1' : '0'); } catch { void 0; }
  if (enabled) spawnP2(); // spawnP2 guards on player/world; safe from pause too
  if (!enabled) despawnP2();
}
setCoopEnabled(coopEnabled);
disposables.listen(coopBtn, 'click', (() => {
  setCoopEnabled(!coopEnabled);
  audio.ui();
  showToast(coopEnabled ? 'Player 2 joined · arrows or second gamepad' : 'Player 2 left', true);
}) as EventListener);
disposables.listen(rewardBtn, 'click', (() => {
  const shown = requestRewardedAd({
    started: () => {
      adPrevMuted = audio.isMuted;
      audio.setMuted(true);
    },
    finished: () => {
      if (!adPrevMuted) audio.setMuted(false);
    },
    error: () => {
      showToast('No bonus ad available right now', true);
    },
    rewarded: () => {
      awardXp('discover');
      celebrate(30);
      showToast('Bonus granted · +XP', true);
    },
  });
  if (!shown) showToast('Bonus ads unavailable here', true);
}) as EventListener);
disposables.listen(resetSettingsBtn, 'click', (() => {
  volMaster.value = '100';
  volMusic.value = '100';
  volSfx.value = '100';
  persistVolumes();
  setFov.value = '62';
  camera.fov = 62;
  camera.updateProjectionMatrix();
  setSens.value = '100';
  input.lookSensitivity = 1;
  setInvertY.checked = false;
  input.invertY = false;
  try {
    localStorage.setItem('pelagic-fov', '62');
    localStorage.setItem('pelagic-sens', '100');
    localStorage.setItem('pelagic-invertY', '0');
  } catch {
    void 0;
  }
  setQuality('high');
  applyMessageMode('quiet');
  applyHudMode('minimal');
  if (audio.isMuted && !crazyMuted()) toggleMute();
  if (reduceMotion !== motionQuery.matches) toggleMotion();
  showToast('Settings reset to defaults', true);
  audio.ui();
}) as EventListener);
disposables.listen(settingsBtn, 'click', (() => openSettings()) as EventListener);
disposables.listen(settingsMenuBtn, 'click', (() => openSettings()) as EventListener);
disposables.listen(settingsClose, 'click', (() => closeSettings()) as EventListener);
disposables.listen(settingsMotionBtn, 'click', (() => toggleMotion()) as EventListener);
disposables.listen(spriteModeBtn, 'click', (() => {
  spriteArt = !spriteArt;
  setCreatureSpriteMode(spriteArt);
  spriteModeBtn.textContent = spriteArt ? 'Art: Sprites' : 'Art: Meshes';
  try {
    localStorage.setItem('pelagic-art-mode', spriteArt ? 'sprites' : 'meshes');
  } catch {
    void 0;
  }
  syncCloud();
  audio.ui();
}) as EventListener);
disposables.listen(settingsQuality, 'change', (() => setQuality(settingsQuality.value as 'high' | 'low' | 'auto')) as EventListener);
disposables.listen(settingsMessages, 'change', (() => applyMessageMode(settingsMessages.value as 'full' | 'quiet' | 'off')) as EventListener);
disposables.listen(settingsHud, 'change', (() => applyHudMode(settingsHud.value as 'minimal' | 'full')) as EventListener);
disposables.listen(fullscreenBtn, 'click', (() => toggleFullscreen()) as EventListener);
disposables.listen(document, 'fullscreenchange', (() => {
  fullscreenEnabled = Boolean(document.fullscreenElement);
  applyFullscreenLabel();
}) as EventListener);
disposables.listen(window, 'keydown', ((event: KeyboardEvent) => {
  if (event.code === 'Escape' && !settingsOverlay.classList.contains('hidden')) {
    event.preventDefault();
    event.stopImmediatePropagation();
    closeSettings();
  }
}) as EventListener, { capture: true });

disposables.listen(qualityBtn, 'click', (() => {
  setQuality(quality === 'high' ? 'low' : quality === 'low' ? 'auto' : 'high');
  showToast(`Quality set to ${quality}`);
  audio.ui();
}) as EventListener);

function chunkKey(x: number, z: number): string {
  return `${Math.floor(x / 150)},${Math.floor(z / 150)}`;
}

function saveExplored(): void {
  try {
    localStorage.setItem('pelagic-explored', JSON.stringify([...explored]));
  } catch {
    void 0;
  }
  syncCloud();
}

function trackExploration(dt: number): void {
  if (!player) return;
  exploreTimer -= dt;
  if (exploreTimer > 0) return;
  exploreTimer = 0.4;
  explored.add(chunkKey(player.position.x, player.position.z));
  if (player.depth > journal.deepest) {
    const gained = Math.floor((player.depth - journal.deepest) / 10);
    journal.deepest = player.depth;
    if (player.depth > 150) void achievements.unlock('deep-sighted');
    if (gained > 0) awardXp('depth', gained);
  }
}

function renderAtlas(): void {
  if (!player || !world) return;
  const ctx = atlasCanvas.getContext('2d');
  if (!ctx) return;
  const w = atlasCanvas.width;
  const h = atlasCanvas.height;
  ctx.clearRect(0, 0, w, h);
  const cell = 34;
  const cx = Math.floor(w / 2);
  const cy = Math.floor(h / 2);
  const [pcx, pcz] = chunkKey(player.position.x, player.position.z).split(',').map(Number);
  const zoneColors: Record<Zone, string> = { reef: '#8fd9c4', open: '#4d9fc0', deep: '#3b5f9c', polar: '#bcd8dc' };
  for (let gx = -7; gx <= 7; gx += 1) {
    for (let gz = -6; gz <= 6; gz += 1) {
      const key = `${pcx + gx},${pcz + gz}`;
      const visited = explored.has(key);
      const zone = world.zoneAt((pcx + gx) * 150 + 75, (pcz + gz) * 150 + 75, 40);
      ctx.fillStyle = zoneColors[zone];
      ctx.globalAlpha = visited ? 0.85 : 0.16;
      ctx.fillRect(cx + gx * cell + 1, cy + gz * cell + 1, cell - 2, cell - 2);
      if (visited) {
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = '#173b46';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx + gx * cell + 1, cy + gz * cell + 1, cell - 2, cell - 2);
      }
    }
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ef9a87';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 9);
  ctx.lineTo(cx - 7, cy + 7);
  ctx.lineTo(cx + 7, cy + 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#173b46';
  ctx.font = '700 12px "Trebuchet MS", sans-serif';
  ctx.fillText(`Charted: ${explored.size} stretches`, 10, 20);
  ctx.fillText(`${Math.floor(player.position.x)} , ${Math.floor(player.position.z)}`, 10, h - 12);
}

// --- Interactive tutorial (step-gated on real input, not a timed slideshow) ---
function tutorialCaptureBaseline(): void {
  tutorialBase = {
    x: player?.position.x ?? 0,
    z: player?.position.z ?? 0,
    boosts: boostPulses,
    meals: journal.meals,
    bios: bioTriggers,
    abilityPresses,
  };
}
function advanceTutorial(): void {
  tutorialStep += 1;
  tutorialCaptureBaseline();
  if (tutorialStep >= TUTORIAL_HINTS.length) {
    tutorialDone = true;
    try { localStorage.setItem('pelagic-tutorial', 'done'); } catch { void 0; }
    showToast('You know the water now · the guide (M) is always here', true);
  } else {
    showToast(TUTORIAL_HINTS[tutorialStep], true);
    tutorialTimer = 7;
  }
}
// --- Local co-op: player 2 (arrow keys or second gamepad) pilots a companion ---
function spawnP2(): void {
  if (p2Rig || !world || !player) return;
  p2Rig = buildCreature(activeDef);
  p2Rig.setScale(clamp(activeDef.size * 0.42 + 0.32, 0.35, 2.1));
  p2Position.set(player.position.x + 4, player.position.y, player.position.z + 4);
  p2Yaw = player.yaw;
  p2Vel.set(0, 0, 0);
  p2BondPrev = input.axis2().bond;
  p2Rig.root.position.copy(p2Position);
  world.scene.add(p2Rig.root);
}
function despawnP2(): void {
  if (!p2Rig) return;
  world?.scene.remove(p2Rig.root);
  p2Rig.dispose();
  p2Rig = null;
}
function updateP2(dt: number): void {
  if (!coopEnabled || !p2Rig || !player || !world || !ecosystem) return;
  const axis = input.axis2();
  p2Yaw += axis.x * dt * 1.9;
  const targetSpeed = axis.y * activeDef.speed * 7 * (axis.boost ? 2.2 : 1);
  const blend = Math.min(1, dt * 3);
  p2Vel.x += (Math.cos(p2Yaw) * targetSpeed - p2Vel.x) * blend;
  p2Vel.z += (-Math.sin(p2Yaw) * targetSpeed - p2Vel.z) * blend;
  p2Position.x += p2Vel.x * dt;
  p2Position.z += p2Vel.z * dt;
  // Drift toward P1's depth so the pair stays together vertically.
  p2Position.y += (player.position.y - p2Position.y) * Math.min(1, dt * 0.5);
  p2Position.y = clamp(p2Position.y, world.heightAt(p2Position.x, p2Position.z) + 1.5, -1.5);
  p2Rig.root.position.copy(p2Position);
  p2Rig.root.rotation.y = p2Yaw;
  const horizSpeed = Math.hypot(p2Vel.x, p2Vel.z);
  p2Rig.update(elapsed, dt, clamp01(horizSpeed / 9), axis.x * 0.4);
  // P2 eats automatically on contact (no eat button; documented simplification).
  const eaten = ecosystem.consumeNear(p2Position, 3.2 + activeDef.size * 0.9, activeDef, horizSpeed);
  if (eaten) {
    journal.meals += 1;
    awardXp('eat');
    showToast(`P2 · ${eaten.name} eaten`, true);
  }
  if (axis.bond && !p2BondPrev && canBond() && ecosystem.bondNear(p2Position, activeDef, 26)) {
    journal.bonds += 1;
    const offspringName = OFFSPRING_NAMES[(journal.bonds - 1) % OFFSPRING_NAMES.length];
    saveOffspring({ name: offspringName, defId: activeDef.id, bornAt: Date.now(), bonds: journal.bonds });
    showToast(`A young one joins you · ${offspringName}`, true);
    celebrate(50);
  }
  p2BondPrev = axis.bond;
}
function teleportPlayer(x: number, y: number, z: number): boolean {
  if (!player || !Number.isFinite(x + y + z)) return false;
  player.position.set(x, y, z);
  player.velocity.set(0, 0, 0);
  cameraTarget.copy(player.position);
  cameraAnchor.copy(player.position);
  camera.position.set(player.position.x, player.position.y + 5, player.position.z + cameraZoom.value);
  return true;
}
function maybeCompleteSanctuary(): void {
  if (endingSeen) return;
  const zonesDone = (['reef', 'open', 'deep', 'polar'] as Zone[]).every((zone) => journal.habitats.includes(zone));
  if (!zonesDone || ui.discoveredCount < 50) return;
  endingSeen = true;
  try { localStorage.setItem('pelagic-ending-seen', '1'); } catch { void 0; }
  endingStatsEl.textContent = `${journal.meals} meals · ${journal.bonds} bonds · ${journal.photographs} photographs · deepest ${Math.round(journal.deepest)} m · ${ui.discoveredCount} species met`;
  endingOverlay.classList.remove('hidden');
  celebrate(120);
  audio.discover();
  void achievements.unlock('sanctuary-heart');
}
// --- Daily tide challenge (one seeded creature + four tasks per UTC day) ---
function dailyDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}
function dailyDefFor(dateKey: string): CreatureDef {
  return catalog.creatures[hashString(`daily-${dateKey}`) % catalog.creatures.length];
}
function persistDailyState(): void {
  if (!dailyState) return;
  try { localStorage.setItem('pelagic-daily-state', JSON.stringify(dailyState)); } catch { void 0; }
}
function ensureDailyState(def: CreatureDef): DailyState {
  const today = dailyDateKey();
  try {
    const raw = JSON.parse(localStorage.getItem('pelagic-daily-state') ?? 'null') as Partial<DailyState> | null;
    if (raw && raw.date === today && raw.defId === def.id && Array.isArray(raw.doneTasks)) {
      dailyState = {
        date: today,
        defId: def.id,
        depthTarget: typeof raw.depthTarget === 'number' ? raw.depthTarget : Math.round(def.depth[1] * 0.75),
        doneTasks: [...new Set(raw.doneTasks.filter((t): t is string => typeof t === 'string' && (['meals', 'photos', 'meet', 'depth'] as string[]).includes(t)))],
        baseMeals: typeof raw.baseMeals === 'number' ? raw.baseMeals : journal.meals,
        basePhotos: typeof raw.basePhotos === 'number' ? raw.basePhotos : journal.photographs,
        baseDiscovered: typeof raw.baseDiscovered === 'number' ? raw.baseDiscovered : ui.discoveredCount,
        complete: raw.complete === true,
      };
      return dailyState;
    }
  } catch {
    void 0;
  }
  dailyState = {
    date: today,
    defId: def.id,
    depthTarget: Math.round(def.depth[1] * 0.75),
    doneTasks: [],
    baseMeals: journal.meals,
    basePhotos: journal.photographs,
    baseDiscovered: ui.discoveredCount,
    complete: false,
  };
  persistDailyState();
  return dailyState;
}
function checkDailyTasks(): void {
  if (!dailyActive || !dailyState || !player) return;
  if (dailyState.date !== dailyDateKey()) {
    // Crossed UTC midnight mid-session: stop counting against the old day.
    dailyActive = false;
    dailyState = null;
    return;
  }
  const tasks: Array<{ id: string; label: string; done: boolean }> = [
    { id: 'meals', label: 'Eat 5 meals', done: journal.meals - dailyState.baseMeals >= 5 },
    { id: 'photos', label: 'Take 2 photographs', done: journal.photographs - dailyState.basePhotos >= 2 },
    { id: 'meet', label: 'Meet 2 new species', done: ui.discoveredCount - dailyState.baseDiscovered >= 2 },
    { id: 'depth', label: `Dive to ${dailyState.depthTarget} m`, done: player.depth >= dailyState.depthTarget },
  ];
  for (const task of tasks) {
    if (task.done && !dailyState.doneTasks.includes(task.id)) {
      dailyState.doneTasks.push(task.id);
      persistDailyState();
      showToast(`Daily tide · ${task.label} — done`, true);
      awardXp('discover');
      audio.discover();
    }
  }
  const doneIds = dailyState.doneTasks;
  if (!dailyState.complete && tasks.every((task) => doneIds.includes(task.id))) {
    dailyState.complete = true;
    persistDailyState();
    showToast("Daily tide complete · today's waters are yours", true);
    celebrate(80);
    void achievements.unlock('daily-tide');
    ui.refreshDailyBtn();
  }
}
function startDaily(): void {
  const def = dailyDefFor(dailyDateKey());
  ensureDailyState(def);
  audio.start();
  audio.ui();
  void beginGame(def, dailyWorldSeed());
}

function showToast(message: string, important = false): void {
  if (messageMode === 'off' || (messageMode === 'quiet' && !important)) return;
  const now = performance.now();
  if (!important && now - lastToastAt < 900) return;
  lastToastAt = now;
  ui.toast(message, important ? 2.4 : 1.6);
}

function refreshAlbum(): void {
  void listPhotos(9).then((photos) => ui.setAlbum(photos)).catch(() => undefined);
}

function persistProgress(): void {
  if (!player) return;
  const data = player.save();
  void saveProgress(data.id, data.growth, data.growthLevel, data.xp).catch(() => undefined);
  if (profileReady) void saveProfile(profileXp).catch(() => undefined);
  syncCloud();
  if (!saveExplained) {
    saveExplained = true;
    showToast('The sea remembers your growth', true);
  }
}

async function refreshMastery(): Promise<void> {
  const records = await listProgress().catch(() => []);
  const ranks: Record<string, number> = {};
  for (const record of records) {
    let rank = 0;
    for (const [index, threshold] of tune.progression.creatureRanks.entries()) if (record.xp >= threshold) rank = index;
    ranks[record.id] = rank;
  }
  if (player) ranks[player.def.id] = player.masteryRank;
  ui.setMastery(ranks, globalTier());
}

const seenBio = new Set<string>();
let activeBioIds = new Set<string>();
let bioTriggers = 0;
const bioEffectKinds: Record<string, EffectKind> = {
  pulse: 'bubbles', ripple: 'bubbles', stream: 'bubbles', shade: 'glow', shimmer: 'glow',
  ink: 'ink', spark: 'glow', bloom: 'bloom', heart: 'bubbles', warm: 'bloom', sonar: 'sonar', shock: 'shock',
};

function triggerBio(id: string, force = false, silent = false): void {
  if (!player) return;
  const info = bioFeedback(id);
  if (!info) return;
  const fresh = !seenBio.has(id);
  if (!fresh && !force) return;
  seenBio.add(id);
  if (fresh) {
    bioTriggers += 1;
    awardXp('bio');
    if (bioTriggers >= 10) void achievements.unlock('many-gifts');
  }
  effects?.burst(bioEffectKinds[info.effect] ?? 'bubbles', player.position, 0.9);
  audio.ability(id);
  if (!silent) showToast(info.message, true);
}

function globalTier(xp = profileXp): number {
  let tier = 0;
  for (const [index, threshold] of tune.progression.globalTiers.entries()) if (xp >= threshold) tier = index;
  return tier;
}

function awardXp(kind: 'eat' | 'discover' | 'depth' | 'photo' | 'bond' | 'bio', multiplier = 1): void {
  if (!player) return;
  const amount = Math.max(1, Math.round(tune.progression.xp[kind] * multiplier));
  const tierBefore = globalTier();
  const ranked = player.addXp(amount);
  profileXp += amount;
  if (profileXp >= 1000) void achievements.unlock('thousand-wonders');
  if (ranked && player.masteryRank >= 3) void achievements.unlock('seasoned-swimmer');
  if (globalTier() >= 3) void achievements.unlock('tide-keeper');
  if (ranked) {
    celebrate(70);
    audio.discover();
    showToast(`${activeDef.name} · mastery rank ${player.masteryRank}`, true);
    void refreshMastery();
  } else if (globalTier() > tierBefore) {
    celebrate(110);
    showToast('The sanctuary grows · new tide tier reached', true);
  }
}

async function beginGame(def: CreatureDef, seedOverride?: number): Promise<void> {
  const [localProgress, profile] = await Promise.all([
    loadProgress(def.id).catch(() => undefined),
    loadProfile().catch(() => undefined),
  ]);
  let progress: { growth: number; growthLevel: number; xp: number } | undefined = localProgress;
  const cloudProgress = cloudSave?.profile?.id === def.id ? cloudSave.profile : undefined;
  if (cloudProgress) {
    progress = progress
      ? { growth: Math.max(progress.growth, cloudProgress.growth), growthLevel: Math.max(progress.growthLevel, cloudProgress.growthLevel), xp: Math.max(progress.xp, cloudProgress.xp) }
      : { growth: cloudProgress.growth, growthLevel: cloudProgress.growthLevel, xp: cloudProgress.xp };
  }
  if (profile) {
    profileXp = Math.max(profileXp, profile.xp);
    profileReady = true;
  }
  startGame(def, seedOverride, progress);
}

function startGame(def: CreatureDef, seedOverride?: number, progress?: { growth: number; growthLevel: number; xp: number }): void {
  clearWorld();
  activeDef = def;
  const seed = seedOverride ?? (debugFlags.has('daily') ? dailyWorldSeed() : ((catalog.worldSeed ^ hashString(def.id)) >>> 0));
  world = new OceanWorld(seed, renderer);
  seenBio.clear();
  activeBioIds.clear();
  player = new Player(def, world, progress);
  ecosystem = new Ecosystem(catalog, world, seed);
  world.scene.add(player.group, ecosystem.group);
  dailyActive = seed === dailyWorldSeed();
  dailyState = dailyActive ? ensureDailyState(activeDef) : null;
  const offspring = loadOffspring();
  if (offspring) {
    const companionDef = catalog.creatures.find((creature) => creature.id === offspring.defId);
    if (companionDef) ecosystem.spawnCompanion(companionDef, player.position.clone().add(new THREE.Vector3(3, 0, 3)));
  }
  if (coopEnabled) spawnP2();
  tutorialCaptureBaseline();
  if (!tutorialDone) tutorialTimer = 0.5;
  if ((quality !== 'low' && !softwareRenderer) || debugFlags.has('forcefx')) {
    postfx = new PostFx(renderer, world.scene, camera);
    effects = new OceanEffects(world.scene);
  }
  if (debugFlags.has('audit')) {
    void import('@zkmake/three-audit').then(({ auditScene }) => {
      console.info('[pelagic audit]', auditScene(world!.scene));
    }).catch(() => undefined);
  }
  if (debugFlags.has('noPlayer')) player.group.visible = false;
  if (debugFlags.has('noAgents')) ecosystem.group.visible = false;
  cameraZoom.value = 8 + clamp(def.size * 1.2, 1.5, 13);
  camera.position.set(0, player.position.y + 5, cameraZoom.value);
  cameraTarget.copy(player.position);
  cameraAnchor.copy(player.position);
  cameraYaw = player.yaw;
  elapsed = 0;
  lastAbility = '';
  abilityHeld = false;
  bondTimer = 0;
  calmMode = false;
  oxygenWarned = false;
  prevGrowthLevel = progress?.growthLevel ?? 0;
  surfaced = false;
  tideTimer = 55;
  activeEvent = '';
  eventTimer = 0;
  if (world) world.currentScale = 1;
  try {
    localStorage.setItem('pelagic-last', def.id);
  } catch {
    void 0;
  }
  lastZone = def.zone;
  void refreshMastery();
  if (!journal.habitats.includes(def.zone)) journal.habitats.push(def.zone);
  audio.setZone(def.zone);
  audio.setVolumes(volumes.master, volumes.music, volumes.sfx);
  audio.setPaused(false);
  crazyGameplayStart();
  state = 'playing';
  void achievements.unlock('first-tide');
  trackBody(def.body);
  ui.hideMenu();
  ui.hidePause();
  ui.hideGuide();
  onboarding.classList.add('hidden');
  const coarse = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  input.setTouchVisible(coarse);
  guideBtn.classList.remove('hidden');
  pauseBtn.classList.remove('hidden');
  muteBtn.classList.remove('hidden');
  (document.activeElement as HTMLElement | null)?.blur?.();
  showToast(`You are ${def.name}. Swim gently.`, true);
  if (dailyActive && dailyState) {
    showToast(`Daily tide · eat 5 · take 2 photographs · meet 2 new species · dive to ${dailyState.depthTarget} m`, true);
  }
  maybeCompleteSanctuary();
}

function clearWorld(): void {
  postfx?.dispose();
  postfx = null;
  effects?.dispose();
  effects = null;
  if (world) {
    if (player) world.scene.remove(player.group);
    if (ecosystem) world.scene.remove(ecosystem.group);
  }
  despawnP2();
  player?.dispose();
  ecosystem?.dispose();
  world?.dispose();
  player = null;
  ecosystem = null;
  world = null;
}

function toMenu(): void {
  persistProgress();
  void refreshMastery();
  clearWorld();
  saveJournal();
  saveExplored();
  calmMode = false;
  crazyGameplayStop();
  state = 'menu';
  audio.setPaused(false);
  ui.showMenu();
  ui.hidePause();
  ui.hideGuide();
  input.setTouchVisible(false);
  guideBtn.classList.add('hidden');
  pauseBtn.classList.add('hidden');
  muteBtn.classList.add('hidden');
}

function renderKeys(): void {
  keyConfig.replaceChildren();
  const map = getKeyMap();
  for (const action of Object.keys(actionLabels) as GameAction[]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = `${actionLabels[action]}<b>${pendingKey === action ? '…' : keyLabel(map[action][0])}</b>`;
    button.addEventListener('click', () => {
      pendingKey = action;
      renderKeys();
      showToast(`Press a key for ${actionLabels[action]}`, true);
    });
    keyConfig.append(button);
  }
}

const rebindHandler = (event: KeyboardEvent): void => {
  if (!pendingKey) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  event.stopPropagation();
  const action = pendingKey;
  pendingKey = null;
  if (event.code !== 'Escape') bindKey(action, event.code);
  renderKeys();
  audio.ui();
};
window.addEventListener('keydown', rebindHandler, true);
disposables.add(() => window.removeEventListener('keydown', rebindHandler, true));
renderKeys();

function pause(openGuide = false): void {
  if (state !== 'playing') return;
  crazyGameplayStop();
  state = openGuide ? 'guide' : 'paused';
  persistProgress();
  saveJournal();
  saveExplored();
  audio.setPaused(true);
  const offspring = loadOffspring();
  pauseCreature.textContent = player && world
    ? `${activeDef.name} · ${activeDef.scientific} · depth ${Math.round(player.depth)} m · ${world.zone} waters${offspring ? ` · ${offspring.name} at your side` : ''}`
    : '';
  if (openGuide) {
    void refreshMastery();
    ui.setAchievements(achievements.list());
    ui.showGuide(journal);
    refreshAlbum();
  }
  else ui.showPause('tip: take your time and listen to the gentle cues');
  const focusTarget = document.getElementById(openGuide ? 'guideClose' : 'resumeBtn');
  focusTarget?.focus({ preventScroll: true });
}

function resume(): void {
  if (state !== 'paused' && state !== 'guide') return;
  ui.hidePause();
  ui.hideGuide();
  atlas.classList.add('hidden');
  crazyGameplayStart();
  state = 'playing';
  audio.setPaused(false);
  p2BondPrev = input.axis2().bond;
  (document.activeElement as HTMLElement | null)?.blur?.();
}

function openGuideFromPause(): void {
  ui.hidePause();
  void refreshMastery();
  ui.setAchievements(achievements.list());
  ui.showGuide(journal);
  refreshAlbum();
  state = 'guide';
}

function closeGuide(): void {
  resume();
}

function shortestAngleDelta(from: number, to: number): number {
  const turn = ((to - from) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
  return turn;
}

function updateCamera(dt: number): void {
  if (!player) return;
  cameraYaw += shortestAngleDelta(cameraYaw, player.yaw) * clamp01(dt * 8);
  const yaw = cameraYaw;
  const pitch = player.pitch;
  const back = new THREE.Vector3(-Math.cos(yaw) * Math.cos(pitch), -Math.sin(pitch) * 0.5, Math.sin(yaw) * Math.cos(pitch));
  const height = tune.camera.height + activeDef.size * 0.35;
  const dx = player.position.x - cameraAnchor.x;
  const dy = player.position.y - cameraAnchor.y;
  const dz = player.position.z - cameraAnchor.z;
  if (Math.abs(dx) > 2.4) cameraAnchor.x += dx - Math.sign(dx) * 2.4;
  if (Math.abs(dy) > 1.6) cameraAnchor.y += dy - Math.sign(dy) * 1.6;
  if (Math.abs(dz) > 2.4) cameraAnchor.z += dz - Math.sign(dz) * 2.4;
  desiredCamera.copy(cameraAnchor).addScaledVector(back, cameraZoom.value);
  desiredCamera.y += height;
  const floor = world?.seabedAt(desiredCamera.x, desiredCamera.z) ?? -40;
  desiredCamera.y = Math.max(desiredCamera.y, floor + 1.8);
  desiredCamera.y = Math.min(desiredCamera.y, -0.4);
  camera.position.x = damp(camera.position.x, desiredCamera.x, tune.camera.followRate, dt);
  camera.position.y = damp(camera.position.y, desiredCamera.y, tune.camera.followRate, dt);
  camera.position.z = damp(camera.position.z, desiredCamera.z, tune.camera.followRate, dt);
  cameraTarget.lerp(cameraAnchor.clone().add(new THREE.Vector3(Math.cos(yaw) * 2, 0.6, -Math.sin(yaw) * 2)), clamp01(dt * 5));
  camera.lookAt(cameraTarget);
  if (shake > 0 && !reduceMotion) {
    const magnitude = Math.min(0.35, shake * tune.feel.shakeScale) * (0.6 + cameraZoom.value / 20);
    camera.position.x += Math.sin(elapsed * 61) * magnitude * 0.6;
    camera.position.y += Math.cos(elapsed * 47) * magnitude;
    camera.position.z += Math.sin(elapsed * 53) * magnitude * 0.4;
  }
}

function buildBlips(): void {
  if (!world || !player || !ecosystem) return;
  const blips: Array<{ x: number; y: number; color: string; size: number }> = [];
  for (let gx = -4; gx <= 4; gx += 1) {
    for (let gz = -4; gz <= 4; gz += 1) {
      const wx = player.position.x + gx * 16;
      const wz = player.position.z + gz * 16;
      const height = world.heightAt(wx, wz);
      const color = height > -18 ? '#d9c9a1' : height > -60 ? '#4f8f8a' : '#2c4a5e';
      blips.push({ x: gx * 11, y: gz * 11, color, size: Math.hypot(gx, gz) * 16 });
    }
  }
  const senseRadius = 26 + activeDef.stats.sense * 0.85 + senseBonus(activeDef) + (activeDef.ability === 'sonar' ? 28 : 0);
  blips.push(...ecosystem.nearby(player.position, Math.min(170, senseRadius)).map((item) => ({
    x: clamp(item.dx * 0.7, -70, 70),
    y: clamp(item.dz * 0.7, -70, 70),
    color: item.def.traits.includes('bioluminescent') ? '#bff4e8' : item.def.behavior.aggression > 0.6 ? '#ef9a87' : '#e9d9a8',
    size: item.distance,
  })));
  hud.setBlips(blips);
}

function updatePlaying(dt: number, frame: ReturnType<Input['poll']>): void {
  if (!world || !player || !ecosystem) return;
  camera.updateMatrixWorld();
  viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  viewFrustum.setFromProjectionMatrix(viewMatrix);
  trackExploration(dt);
  world.motionScale = reduceMotion ? 0.25 : 1;
  elapsed += dt * (reduceMotion ? 0.4 : 1);
  if (!tutorialDone && !auditMode) {
    // Interactive steps: advance only when the player actually does the thing;
    // the timer merely re-shows the current hint every 7s.
    tutorialTimer -= dt;
    if (tutorialTimer <= 0) {
      showToast(TUTORIAL_HINTS[tutorialStep], true);
      tutorialTimer = 7;
    }
    const base = tutorialBase;
    const stepDone = tutorialStep === 0
      ? Math.hypot(player.position.x - base.x, player.position.z - base.z) > 4
      : tutorialStep === 1 ? boostPulses > base.boosts
      : tutorialStep === 2 ? journal.meals > base.meals
      : tutorialStep === 3 ? abilityPresses > base.abilityPresses
      : false; // step 4 (open the guide) is checked in frame(), state === 'guide'
    if (stepDone) advanceTutorial();
  }
  totalPlaySeconds += dt;
  journal.minutes = totalPlaySeconds / 60;
  for (const mark of [5, 15, 30, 60]) {
    if (journal.minutes >= mark && !milestones.has(mark)) {
      milestones.add(mark);
      showToast(`${mark} minutes adrift · the sea knows your shape`);
      audio.discover();
    }
  }
  if (player.oxygen < player.maxOxygen * 0.25 && !oxygenWarned) {
    oxygenWarned = true;
    showToast(player.isAirBreathing ? 'Low air · swim to the surface' : 'The water feels thin · slow down', true);
    audio.danger();
    audio.lowOxygen();
  }
  if (player.oxygen > player.maxOxygen * 0.6) oxygenWarned = false;
  if (player.isAirBreathing && player.position.y > -3.4 && !surfaced) {
    surfaced = true;
    audio.bubble();
    showToast('A long, clean breath');
  }
  if (player.position.y < -9) surfaced = false;
  if (ecosystem.nearby(player.position, 22).some((item) => item.def.id === activeDef.id)) {
    player.stamina = Math.min(player.maxStamina, player.stamina + dt * 3);
  }
  journal.deepest = Math.max(journal.deepest, player.depth);
  journal.bestDepth[activeDef.id] = Math.max(journal.bestDepth[activeDef.id] ?? 0, player.depth);
  ambientTimer -= dt;
  if (ambientTimer <= 0) {
    ambientTimer = ambienceRng.range(6, 14);
    const mammals = ecosystem.nearby(player.position, 70).some((item) => item.def.group === 'Marine mammal');
    if (world && world.isNight && mammals) audio.ability('sonar');
    else if (world && world.zone === 'deep' && world.isNight && ambienceRng.chance(0.35)) audio.ability('sonar');
    else audio.bubble();
  }
  world.update(dt, player.position);

  if (world.zone !== lastZone) {
    lastZone = world.zone;
    if (!journal.habitats.includes(lastZone)) journal.habitats.push(lastZone);
    maybeCompleteSanctuary();
    audio.setZone(lastZone);
    const names: Record<Zone, string> = { reef: 'the sunlit reef', open: 'the open blue', deep: 'the twilight deep', polar: 'the polar seas' };
    showToast(`You drift into ${names[lastZone]}`);
  }

  tideTimer -= dt;
  eventTimer -= dt;
  if (eventTimer <= 0 && activeEvent === 'Glass-calm water') {
    world.currentScale = 1;
    activeEvent = '';
  }
  const zoneNow = world.zone;
  if (tideTimer <= 0) {
    tideTimer = eventRng.range(75, 140);
    const roll = eventRng.next();
    if (roll < 0.32) {
      ecosystem.bloom(player.position);
      effects?.burst('bloom', player.position, 2.4);
      activeEvent = 'Plankton bloom';
      eventTimer = 28;
    } else if (roll < 0.58) {
      const rare = catalog.creatures.filter((creature) => creature.rarity === 'rare' && creature.zone === zoneNow);
      ecosystem.visit(player.position, eventRng.pick(rare.length > 0 ? rare : catalog.creatures));
      activeEvent = 'A visiting giant';
      eventTimer = 22;
    } else if (roll < 0.8) {
      world.currentScale = 0.25;
      activeEvent = 'Glass-calm water';
      eventTimer = 32;
    } else {
      ecosystem.bloom(player.position);
      player.hunger = Math.min(100, player.hunger + 18);
      activeEvent = 'Feeding frenzy';
      eventTimer = 20;
    }
    audio.discover();
    playMotif(zoneNow, 'tide');
    showToast(`The tide brings ${activeEvent.toLowerCase()}`);
  }

  const playerPosition = player.position;
  if (frame.boost && !lastBoost) {
    boostPulses += 1;
    effects?.burst('bubbles', playerPosition, 0.55);
    audio.bubble();
    audio.boostWhoosh();
  }
  lastBoost = frame.boost;
  if (frame.moveY > 0.5 && activeDef.speed < 0.1 && !lastThrust) {
    thrustPulses += 1;
    effects?.burst('bubbles', playerPosition, 0.4);
    audio.bubble();
  }
  lastThrust = frame.moveY > 0.5;
  const kinNearby = ecosystem.nearby(player.position, 26).some((item) => item.def.id === activeDef.id);
  if (activeDef.traits.includes('social') && kinNearby) player.stress = Math.max(0, player.stress - dt * 1.4);
  const mealsBefore = journal.meals;
  player.update(dt, frame, world, ecosystem, (food: FoodTarget) => {
    journal.meals += 1;
    awardXp('eat');
    void achievements.unlock('first-meal');
    if (journal.meals >= 50) void achievements.unlock('fifty-meals');
    if ((player?.growthLevel ?? 0) >= 5) void achievements.unlock('growing-up');
    impact(tune.feel.hitstopEat, 0.1);
    effects?.burst('bubbles', playerPosition, 0.7);
    tikPop();
    rumble(0.2, 0.3, 80);
    if (food.name === 'pearl') audio.ability('glow');
    else if (food.name === 'plankton') audio.bubble();
    audio.eat();
    const label = food.name === 'pearl' ? 'A smooth pearl' : food.name === 'prey' ? 'A quick meal' : food.name === 'algae' ? 'Sweet algae' : food.name === 'plankton' ? 'A drift of plankton' : 'A little detritus';
    showToast(`${label} · +${Math.round(food.nutrition)} fullness`, true);
  }, (amount: number) => {
    if (!calmMode) player?.damage(amount);
    impact(tune.feel.hitstopDamage, 0.22);
    audio.danger();
  });
  if (player.growthLevel > prevGrowthLevel) {
    prevGrowthLevel = player.growthLevel;
    showToast(`You grew · level ${player.growthLevel}`, true);
    celebrate(45);
    audio.discover();
  }
  updateP2(dt);
  checkDailyTasks();
  bondTimer = Math.max(0, bondTimer - dt);
  if (frame.bond && bondTimer <= 0) {
    if (canBond() && ecosystem.bondNear(player.position, activeDef, 26)) {
      bondTimer = 24;
      impact(tune.feel.hitstopBond, 0.28);
      celebrate(70);
      journal.bonds += 1;
      const offspringName = OFFSPRING_NAMES[(journal.bonds - 1) % OFFSPRING_NAMES.length];
      saveOffspring({ name: offspringName, defId: activeDef.id, bornAt: Date.now(), bonds: journal.bonds });
      showToast(`A young one joins you · ${offspringName}`, true);
      awardXp('bond');
      void achievements.unlock('first-bond');
      if (journal.bonds >= 10) void achievements.unlock('ten-bonds');
      playMotif(activeDef.zone, 'bond');
      rumble(0.4, 0.6, 180);
      player.growth = Math.max(0, player.growth - Math.round(90 / bondGrowthBonus(activeDef)));
      audio.discover();
      showToast(`A young ${activeDef.name} joined the sanctuary`, true);
    } else {
      bondTimer = 2;
      const hint = player.hunger <= 60 ? 'Bonding needs a full belly'
        : player.growth <= 55 ? 'Grow larger before bonding'
          : 'Find a kindred spirit nearby';
      showToast(hint, true);
    }
  }
  if (player.activeAbility && player.activeAbility !== lastAbility) {
    lastAbility = player.activeAbility;
    if (player.activeAbility !== 'none') effects?.burst(player.activeAbility as EffectKind, player.position, 1.3);
    audio.ability(player.activeAbility);
  } else if (!player.activeAbility) lastAbility = '';
  if (frame.ability && !abilityHeld) {
    abilityPresses += 1;
    const targetBio = player.activeAbility === 'none'
      ? activeBioStates()[0]?.id ?? ''
      : triggeredBio(activeDef, player.activeAbility);
    if (targetBio) triggerBio(targetBio, true);
    else {
      audio.ability('none');
      showToast('Call · the sea listens', true);
    }
  }
  effects?.update(dt);
  ecosystem.update(dt, elapsed, world, player, (def) => {
    journal.encounters[def.id] = (journal.encounters[def.id] ?? 0) + 1;
    if (ui.discover(def.id)) {
      awardXp('discover');
      void achievements.unlock('first-discovery');
      if (def.rarity === 'rare' || def.rarity === 'legendary') void achievements.unlock('rare-visitor');
      if (ui.discoveredCount === catalog.creatures.length) void achievements.unlock('whole-sea');
    maybeCompleteSanctuary();
      const zoneCount = (zone: Zone): number => catalog.creatures.filter((creature) => creature.zone === zone && ui.hasDiscovered(creature.id)).length;
      if (zoneCount('reef') >= 10) void achievements.unlock('reef-regular');
      if (zoneCount('open') >= 10) void achievements.unlock('blue-wanderer');
      if (zoneCount('polar') >= 5) void achievements.unlock('cold-comfort');
      if (activeDef.traits.includes('curious')) awardXp('bio');
      impact(tune.feel.hitstopDiscover, 0.18);
      celebrate(def.rarity === 'rare' || def.rarity === 'legendary' ? 90 : 35);
      effects?.burst('bloom', playerPosition, 1.6);
      tikSuccess();
      playMotif(zoneNow, 'discover');
      audio.discover();
      rumble(0.3, 0.5, 120);
      if (def.rarity === 'rare' || def.rarity === 'legendary') sparkleTimer = 2.4;
      showToast(`Field guide · ${def.name} · ${def.diet} · ${def.movement} mover`, true);
    }
  }, (amount: number) => {
    if (!calmMode) player?.damage(amount);
    impact(tune.feel.hitstopDamage, 0.22);
    audio.danger();
  }, (message, kind) => {
    if (kind === 'start' || kind === 'win' || kind === 'escape') showToast(message, true);
  }, viewFrustum);
  if (frame.eat && journal.meals === mealsBefore) {
    const duel = ecosystem.playerDuel(player);
    if (duel) {
      showToast(duel.message, true);
      if (duel.kind === 'strike') audio.eat();
      if (duel.kind === 'win') {
        journal.duels += 1;
        awardXp('bond');
        celebrate(70);
        effects?.burst('bloom', playerPosition, 1.3);
        audio.discover();
      }
      if (duel.kind === 'escape') {
        journal.escapes += 1;
        rumble(0.3, 0.4, 140);
        audio.bubble();
      }
    }
  }
  player.rig.update(elapsed, dt, clamp01(player.currentSpeed / 12), frame.moveX * 0.4);
  sparkleTimer = Math.max(0, sparkleTimer - dt);
  if (sparkleTimer > 0) player.rig.setGlow(1.5);
  updateCamera(dt);
  if (frame.photo) {
    photoCount += 1;
    photoCountTotal += 1;
    journal.photographs += 1;
    awardXp('photo');
    if (photoCountTotal >= 10) void achievements.unlock('photographer');
    photoFrame.classList.add('show');
    document.body.classList.add('photo-mode');
    photoFrameTimer = 1.1;
    audio.discover();
    const subject = ecosystem.nearby(player.position, 20)[0];
    const facing = new THREE.Vector3(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
    const inFront = subject ? facing.x * subject.dx + facing.z * subject.dz > 0 : false;
    const composition = subject && inFront ? clamp01(1 - subject.distance / 20) : 0;
    if (composition > 0.55 && fineShotCooldown <= 0) {
      fineShotCooldown = 3;
      void achievements.unlock('fine-shot');
      awardXp('photo', 0.5);
      celebrate(20);
      showToast(`Fine shot · ${subject.def.name} fills the frame`, true);
    } else {
      showToast(`A moment kept · photograph ${photoCount}`, true);
    }
    try {
      const link = document.createElement('a');
      link.download = `pelagic-${photoCount}.png`;
      if (postfx) postfx.render(0);
      else renderer.render(world.scene, camera);
      link.href = renderer.domElement.toDataURL('image/png');
      // Store a downscaled JPEG in the album/cloud sync (hundreds of KB
      // instead of multi-MB PNGs); the download above stays full-res PNG.
      let storedPhoto = link.href;
      try {
        const scale = Math.min(1, 640 / renderer.domElement.width);
        if (scale < 1) {
          const copy = document.createElement('canvas');
          copy.width = Math.round(renderer.domElement.width * scale);
          copy.height = Math.round(renderer.domElement.height * scale);
          copy.getContext('2d')?.drawImage(renderer.domElement, 0, 0, copy.width, copy.height);
          storedPhoto = copy.toDataURL('image/jpeg', 0.82);
        }
      } catch {
        // Fall back to storing the full PNG data.
      }
      void savePhoto(activeDef.name, storedPhoto).catch((error: unknown) => console.warn('[pelagic-save] photo save failed', error));
      if (!auditMode) link.click();
    } catch {
      void 0;
    }
  }
  if (player.health <= 0) {
    player.reset();
    respawnFade.classList.add('show');
    respawnFadeTimer = 0.45;
    showToast('The sea carried you back · your growth is kept', true);
  }
  buildBlips();
  const glowLevel = player.activeAbility === 'glow' || player.activeAbility === 'shock' ? 1
    : activeDef.traits.includes('bioluminescent') ? world.night : 0;
  postfx?.setMood(world.zone, world.night, glowLevel);
  const threatNear = ecosystem.nearby(player.position, 34).some((item) => item.def.behavior.aggression > 0.65 && item.distance < 24);
  const intensity = threatNear ? 1.5 : frame.boost && frame.moveY > 0.2 ? 1.35 : player.health < 50 || player.oxygen < 30 ? 1.2 : world.night > 0.6 ? 0.85 : 1;
  audio.setIntensity(intensity);
  audio.update();
}

function activeBioStates(): Array<{ id: string; glyph: string; label: string; color: string }> {
  if (!player || !world) return [];
  const states: Array<{ id: string; glyph: string; label: string; color: string }> = [];
  for (const id of activeDef.bioFunctions) {
    const info = bioFeedback(id);
    if (!info) continue;
    let on = false;
    switch (id) {
      case 'ram_ventilation': on = player.currentSpeed > 2.5; break;
      case 'dive_reflex': on = player.depth > 55 && player.currentSpeed < 4; break;
      case 'blue_blood': on = player.depth > 90; break;
      case 'electroreception': on = (ecosystem?.nearby(player.position, electroreceptionRange(activeDef)).length ?? 0) > 0; break;
      case 'lateral_line': on = player.currentSpeed > 1; break;
      case 'filter_feeding': on = player.currentSpeed > filterSpeedGate(activeDef); break;
      case 'countershading': on = true; break;
      case 'bioluminescence': on = world.night > 0.4; break;
      case 'chromatophores': on = player.activeAbility === 'camouflage'; break;
      case 'ink': on = player.activeAbility === 'ink'; break;
      case 'lure': on = player.activeAbility === 'glow'; break;
      case 'echolocation': on = player.activeAbility === 'sonar'; break;
      case 'electric_organ': on = player.activeAbility === 'shock'; break;
      case 'venom': on = (ecosystem?.nearby(player.position, 18).some((item) => item.def.behavior.aggression > 0.6) ?? false); break;
      case 'regeneration': on = player.health < player.maxHealth && player.hunger > 35; break;
      case 'lactation':
      case 'male_pregnancy': on = player.growth > 55 && player.hunger > 60; break;
      case 'salt_glands': on = player.depth < 25; break;
      case 'temperature_sex': on = world.zone === 'reef' && player.depth < 45; break;
      case 'cleaner_symbiosis': on = (ecosystem?.nearby(player.position, 20).some((item) => bioFeedback('cleaner_symbiosis') && item.def.id === 'cleaner-shrimp') ?? false); break;
      case 'ultraviolet': on = world.getWeather(player.depth).daylight > 0.2 && world.getWeather(player.depth).daylight < 0.8; break;
      default: on = false;
    }
    if (on) states.push({ id, glyph: BIOLOGY[id]?.glyph ?? '', label: info.label, color: info.color });
  }
  return states;
}

function canBond(): boolean {
  return Boolean(player && player.hunger > 60 && player.growth > 55 && bondTimer <= 0);
}

function currentObjective(): string {
  if (!player) return 'Drift and listen';
  if (player.stress > 0.45) return 'Find comfortable water';
  if (player.hunger < 60) return 'Graze · eat what your diet allows';
  if (player.growth < 55) return 'Grow · feeding makes you larger';
  const kin = ecosystem?.nearby(player.position, 26).some((item) => item.def.id === activeDef.id);
  if (kin && canBond()) return 'Bond · raise a young one among kin';
  return 'Wander · meet someone new and chart the sea';
}

function renderHud(dt: number): void {
  if (!player || !world) return;
  const nearbyRadius = 20 + activeDef.stats.sense * 0.55 + senseBonus(activeDef) + (player.activeAbility === 'sonar' ? 60 : 0);
  const nearby = ecosystem?.nearby(player.position, nearbyRadius) ?? [];
  const bioStates = activeBioStates();
  const freshBio = bioStates.filter((state) => !activeBioIds.has(state.id)).map((state) => state.id);
  for (const id of freshBio) triggerBio(id, false, true);
  if (freshBio.length > 1) showToast(`${freshBio.length} adaptations awake`, true);
  else if (freshBio.length === 1) showToast(bioFeedback(freshBio[0])?.message ?? '', true);
  activeBioIds = new Set(bioStates.map((state) => state.id));
  const flow = world.currentAt(player.position.x, player.position.z, world.time);
  const stateForHud: HudState = {
    player: player.snapshot(),
    def: activeDef,
    zone: world.zone,
    daylight: world.getWeather(player.depth).daylight,
    growthGoal: 100 + player.growthLevel * 90,
    masteryRank: player.masteryRank,
    xp: player.xp,
    discovered: ui.discoveredCount,
    total: catalog.creatures.length,
    nearby: nearby.slice(0, 3).map((item) => ({ name: item.def.name, distance: item.distance })),
    objective: currentObjective(),
    kinNear: (ecosystem?.nearby(player.position, 26).some((item) => item.def.id === activeDef.id) ?? false),
    foodHint: (() => {
      const distance = ecosystem?.foodNear(player.position, 10 + activeDef.size * 2, activeDef);
      return distance === null || distance === undefined ? '' : `E · edible food ${Math.round(distance)} m`;
    })(),
    activeBio: bioStates,
    event: activeEvent,
    day: Math.floor(world.time / 420) + 1,
    home: activeDef.zone,
    preferredDepth: [activeDef.depth[0], Math.min(activeDef.depth[1], 200)],
    currentX: flow.x,
    currentZ: flow.z,
    yaw: player.yaw,
    threat: nearby.some((item) => item.def.behavior.aggression > 0.65 && item.distance < 30),
    calm: calmMode,
    bondReady: 1 - clamp01(bondTimer / 24),
    fps,
  };
  hud.render(stateForHud, dt);
}

function frame(now: number): void {
  if (disposed) return;
  frameCount += 1;
  telemetry.begin();
  const rawDt = (now - lastFrame) / 1000;
  lastFrame = now;
  const dt = clamp(rawDt, 0, 0.12);
  fps = lerp(fps, 1 / Math.max(0.0001, rawDt), 0.06);
  const inputFrame = input.poll(dt);
  if (injectedFrame && injectedFrames > 0) {
    Object.assign(inputFrame, injectedFrame);
    injectedFrames -= 1;
    if (injectedFrames === 0) injectedFrame = null;
  }
  if (state === 'playing' && inputFrame.zoom !== 0) {
    gsap.to(cameraZoom, {
      value: clamp(cameraZoom.value + inputFrame.zoom * tune.camera.zoomStep, tune.camera.zoomMin, tune.camera.zoomMax),
      duration: 0.3,
      ease: 'power2.out',
      overwrite: true,
    });
  }

  if (inputFrame.pause) {
    if (state === 'playing') pause();
    else if (state === 'paused' || state === 'guide') resume();
  }
  if (inputFrame.guide) {
    if (state === 'playing') pause(true);
    else if (state === 'guide') closeGuide();
    else if (state === 'paused') openGuideFromPause();
  }
  if (inputFrame.mute) toggleMute();

  if (inputFrame.calm && state === 'playing') {
    calmMode = !calmMode;
    showToast(calmMode ? 'Calm waters · nothing can hurry you' : 'The tide returns to its rhythm');
  }
  saveTimer -= rawDt;
  if (saveTimer <= 0 && state === 'playing') {
    saveTimer = 20;
    persistProgress();
    saveJournal();
    saveExplored();
  }
  hitstop = Math.max(0, hitstop - rawDt);
  shake = Math.max(0, shake - rawDt * tune.feel.shakeDecay);
  const repeatFrame = { ...inputFrame, lookX: 0, lookY: 0, eat: false, ability: false, bond: false, photo: false, calm: false, pause: false, guide: false, mute: false };
  if (!tutorialDone && !auditMode && tutorialStep === 4 && ui.isGuideOpen) advanceTutorial();
  simAccumulator = Math.min(simAccumulator + dt, 0.25);
  const fixedStep = 1 / 60;
  let step = 0;
  while (simAccumulator >= fixedStep && step < 8) {
    const simulationDt = hitstop > 0 ? 0 : fixedStep * (calmMode ? 0.55 : 1);
    if (state === 'playing') updatePlaying(simulationDt, step === 0 ? inputFrame : repeatFrame);
    else if (world) {
      world.update(fixedStep * 0.25, player?.position ?? new THREE.Vector3());
      audio.update();
    }
    simAccumulator -= fixedStep;
    step += 1;
  }
  abilityHeld = inputFrame.ability;
  ui.update(dt, now / 1000);
  if (respawnFadeTimer > 0) {
    respawnFadeTimer = Math.max(0, respawnFadeTimer - dt);
    if (respawnFadeTimer === 0) respawnFade.classList.remove('show');
  }
  if (photoFrameTimer > 0) {
    photoFrameTimer = Math.max(0, photoFrameTimer - dt);
    if (photoFrameTimer === 0) {
      photoFrame.classList.remove('show');
      document.body.classList.remove('photo-mode');
    }
  }
  fineShotCooldown = Math.max(0, fineShotCooldown - dt);
  const throttle = softwareRenderer ? 160 : 0;
  if (!contextLost && !debugFlags.has('norender') && (!debugFlags.has('oncerender') || renderCount === 0) && now - lastRender >= throttle) {
    if (world && postfx) postfx.render(dt);
    else if (world) renderer.render(world.scene, camera);
    else renderer.render(emptyScene, camera);
    renderCount += 1;
    lastRender = now;
  }
  if (state === 'playing' || state === 'paused' || state === 'guide') {
    // HUD canvas redraw at ~15 Hz while playing (bars/blips don't need 60 Hz
    // repaints); paused/guide states still render every frame.
    hudThrottle += dt;
    if (state !== 'playing' || hudThrottle >= 1 / 15) {
      renderHud(hudThrottle);
      hudThrottle = 0;
    }
  } else hud.clear();
  // Screen-reader status: throttled, change-only zone + health-band updates.
  srTimer += dt;
  if (srTimer >= 1) {
    srTimer = 0;
    const band = !player ? '' : player.health < 25 ? 'critical health' : player.health < 55 ? 'low health' : 'healthy';
    const signature = `${world?.zone ?? ''}:${band}`;
    if (state === 'playing' && signature !== srSignature) {
      srSignature = signature;
      srStatus.textContent = `${activeDef.name}. ${band}. ${world?.zone ?? ''} waters.`;
    }
  }
  const level = telemetry.end(rawDt * 1000);
  if (level !== null && quality === 'auto') applyDprLevel(level);
  rafHandle = requestAnimationFrame(frame);
}

// Dialog focus trap + Escape handling (capture phase, so Escape never also
// reaches the Input pause edge and double-toggles).
const overlayPriority = ['ending', 'ctxLost', 'settings', 'atlas', 'guide', 'pause', 'onboarding', 'menu'] as const;
function topmostOverlay(): HTMLElement | null {
  for (const id of overlayPriority) {
    const el = document.getElementById(id);
    if (el && !el.classList.contains('hidden')) return el;
  }
  return null;
}
disposables.listen(document, 'keydown', ((event: KeyboardEvent) => {
  if (event.key === 'Tab') {
    const top = topmostOverlay();
    if (!top) return;
    const focusables = [...top.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')]
      .filter((el) => el.getClientRects().length > 0);
    if (focusables.length === 0) return;
    const active = document.activeElement as HTMLElement | null;
    if (!active || !top.contains(active)) {
      event.preventDefault();
      focusables[0].focus();
    } else if (event.shiftKey && active === focusables[0]) {
      event.preventDefault();
      focusables[focusables.length - 1].focus();
    } else if (!event.shiftKey && active === focusables[focusables.length - 1]) {
      event.preventDefault();
      focusables[0].focus();
    }
    return;
  }
  if (event.key !== 'Escape') return;
  if (!endingOverlay.classList.contains('hidden')) {
    event.preventDefault();
    event.stopPropagation();
    endingOverlay.classList.add('hidden');
  } else if (!settingsOverlay.classList.contains('hidden')) {
    event.preventDefault();
    event.stopPropagation();
    closeSettings();
  } else if (!atlas.classList.contains('hidden')) {
    event.preventDefault();
    event.stopPropagation();
    atlasClose.click();
  } else if (state === 'guide') {
    event.preventDefault();
    event.stopPropagation();
    closeGuide();
  } else if (state === 'paused') {
    event.preventDefault();
    event.stopPropagation();
    resume();
  }
}) as EventListener, { capture: true });

disposables.listen(guideBtn, 'click', (() => {
  if (state === 'playing') pause(true);
  else if (state === 'guide') closeGuide();
  else if (state === 'paused') openGuideFromPause();
}) as EventListener);
disposables.listen(muteBtn, 'click', (() => toggleMute()) as EventListener);
disposables.listen(atlasOpen, 'click', (() => {
  if (state !== 'paused' && state !== 'guide') return;
  ui.hidePause();
  ui.hideGuide();
  atlas.classList.remove('hidden');
  state = 'guide';
  renderAtlas();
}) as EventListener);
function travelToZone(zone: Zone | 'spawn'): void {
  if (!world || !player) return;
  if (zone === 'spawn') {
    teleportPlayer(0, Math.max(player.position.y, -12), 0);
    showToast('Back to the shallows', true);
    return;
  }
  const depth = zone === 'deep' ? 90 : zone === 'polar' ? 12 : zone === 'reef' ? 10 : 26;
  let tx = 0;
  let tz = 0;
  let found = false;
  for (let r = 0; r <= 900 && !found; r += 25) {
    for (let a = 0; a < Math.PI * 2 && !found; a += Math.PI / 8) {
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (world.zoneAt(x, z, depth) === zone) {
        tx = x;
        tz = z;
        found = true;
      }
    }
  }
  if (!found) {
    showToast('No way there yet · keep swimming', true);
    return;
  }
  const ty = Math.max(-depth, world.heightAt(tx, tz) + 3);
  teleportPlayer(tx, ty, tz);
  const names: Record<Zone, string> = { reef: 'the sunlit reef', open: 'the open blue', deep: 'the twilight deep', polar: 'the polar seas' };
  showToast(`Swimming to ${names[zone]}`, true);
  audio.bubble();
}
disposables.listen(atlasTravel, 'click', ((event: Event) => {
  const btn = (event.target as HTMLElement).closest('[data-travel]') as HTMLButtonElement | null;
  if (!btn?.dataset.travel) return;
  travelToZone(btn.dataset.travel as Zone | 'spawn');
  atlasClose.click();
}) as EventListener);
disposables.listen(endingClose, 'click', (() => {
  endingOverlay.classList.add('hidden');
  audio.ui();
}) as EventListener);
disposables.listen(exportSaveBtn, 'click', (() => {
  const data: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key && key.startsWith('pelagic-')) {
      const value = localStorage.getItem(key);
      if (value !== null) data[key] = value;
    }
  }
  const blob = new Blob([JSON.stringify({ app: 'pelagic-sanctuary', version: 2, data }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'pelagic-save.json';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  showToast('Save exported · photos stay in this browser', true);
}) as EventListener);
disposables.listen(importSaveInput, 'change', (() => {
  const file = importSaveInput.files?.[0];
  importSaveInput.value = '';
  if (!file) return;
  void file.text()
    .then((text) => {
      const parsed = JSON.parse(text) as { data?: Record<string, unknown> };
      if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object' || Array.isArray(parsed.data)) throw new Error('bad save file');
      let count = 0;
      for (const [key, value] of Object.entries(parsed.data)) {
        if (key.startsWith('pelagic-') && typeof value === 'string') {
          localStorage.setItem(key, value);
          count += 1;
        }
      }
      if (count === 0) throw new Error('no pelagic entries in save file');
      showToast(`Save imported · ${count} entries · reloading`, true);
      setTimeout(() => window.location.reload(), 600);
    })
    .catch((error: unknown) => {
      console.warn('[pelagic-save] import failed', error);
      showToast('That save file could not be read', true);
    });
}) as EventListener);
function applyLang(lang: Lang): void {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = translate(key, lang);
  });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => {
    const key = el.getAttribute('data-i18n-ph');
    if (key) el.setAttribute('placeholder', translate(key, lang));
  });
  const bioAll = document.querySelector('#bioFilter option[value="all"]');
  if (bioAll) bioAll.textContent = translate('bio.any', lang);
  setLang.value = lang;
}
applyLang(loadLangPref());
disposables.listen(setLang, 'change', (() => {
  const lang: Lang = setLang.value === 'es' ? 'es' : 'en';
  saveLangPref(lang);
  applyLang(lang);
}) as EventListener);

disposables.listen(atlasClose, 'click', (() => {
  atlas.classList.add('hidden');
  resume();
}) as EventListener);
disposables.listen(pauseBtn, 'click', (() => {
  if (state === 'playing') pause();
  else resume();
}) as EventListener);
disposables.listen(tideBtn, 'click', (() => {
  if (state !== 'paused' && state !== 'guide') return;
  void beginGame(activeDef, new Rng(Date.now() >>> 0).int(1, 2147483646));
  showToast('A new tide reshapes the sea · your growth stays', true);
}) as EventListener);
window.addEventListener('pageshow', ((event: PageTransitionEvent) => {
  if (event.persisted) window.location.reload();
}) as EventListener);
disposables.listen(window, 'pagehide', (() => {
  if (state === 'playing') crazyGameplayStop();
  disposed = true;
  cancelAnimationFrame(rafHandle);
  gsap.killTweensOf(cameraZoom);
  persistProgress();
  saveJournal();
  saveExplored();
  disposables.clear();
  input.dispose();
  ui.dispose();
  clearWorld();
  telemetry.dispose();
  audio.dispose();
}) as EventListener);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(new URL('sw.js', document.baseURI).href)
      .catch((error: unknown) => console.warn('[pelagic] service worker registration failed', error));
  });
}

try {
  if (localStorage.getItem('pelagic-onboard') !== 'done') onboarding.classList.remove('hidden');
} catch {
  onboarding.classList.remove('hidden');
}
disposables.listen(onboardStart, 'click', (() => {
  if (onboardDont.checked) {
    try {
      localStorage.setItem('pelagic-onboard', 'done');
    } catch {
      void 0;
    }
  }
  onboarding.classList.add('hidden');
  audio.start();
  audio.ui();
  if (crazyLikely()) {
    const starter = catalog.creatures.find((creature) => creature.id === 'great-white-shark') ?? catalog.creatures[0];
    void beginGame(starter);
  }
}) as EventListener);
disposables.listen(window, 'pointerdown', ((event: PointerEvent) => {
  if (event.pointerType === 'touch' && state === 'playing') touchUi.classList.remove('hidden');
}) as EventListener, { capture: true });

interface PelagicAuditApi {
  list(): Array<{ id: string; name: string; body: string; speed: number; movement: string }>;
  resume(): void;
  start(id: string): boolean;
  npc(): void;
  duel(): boolean;
  bio(): void;
  press(action: string, frames?: number): void;
  sample(): Record<string, number | boolean | string>;
  fish(): Array<{ slug: string; loaded: boolean; length: number; centre: [number, number, number]; position: [number, number, number]; radius: number; velocity: [number, number] }>;
  teleport(x: number, y: number, z: number): boolean;
  sprites(): Array<{ id: string; name: string; body: string; issue: string }>;
  runSelfTests(): Record<string, { pass: boolean; detail?: string }>;
  rigAudit(): Array<{ id: string; name: string; body: string; detached: string[] }>;
}

const auditActions: Record<string, Partial<InputFrame>> = {
  swim: { moveY: 1 },
  turn: { moveX: 1 },
  boost: { moveY: 1, boost: true },
  eat: { eat: true },
  call: { ability: true },
  bio: { ability: true },
  bond: { bond: true },
  photo: { photo: true },
  ascend: { ascend: true },
  descend: { descend: true },
  look: { lookX: 0.12, lookY: 0.08 },
  guide: { guide: true },
  pause: { pause: true },
  rest: {},
};

const auditApi: PelagicAuditApi = {
  list: () => catalog.creatures.map((def) => ({ id: def.id, name: def.name, body: def.body, speed: def.speed, movement: def.movement })),
  resume: () => {
    injectedFrame = null;
    injectedFrames = 0;
    ui.hidePause();
    ui.hideGuide();
    state = 'playing';
    audio.setPaused(false);
  },
  start: (id) => {
    const def = catalog.creatures.find((creature) => creature.id === id);
    if (!def) return false;
    auditMode = true;
    seenBio.clear();
    activeBioIds.clear();
    bioTriggers = 0;
    startGame(def);
    return true;
  },
  duel: () => ecosystem?.forceDuel() ?? false,
  bio: () => {
    if (!player) return;
    const ability = player.activeAbility || activeDef.ability;
    const target = ability === 'none' ? activeBioStates()[0]?.id ?? '' : triggeredBio(activeDef, ability);
    if (target) triggerBio(target, true);
    else {
      audio.ability('none');
      showToast('Call · the sea listens', true);
    }
  },
  npc: () => {
    if (!ecosystem || !player) return;
    const neighbour = catalog.creatures.find((creature) => creature.id === 'clownfish') ?? catalog.creatures[0];
    ecosystem.visit(player.position, neighbour);
    ecosystem.visit(player.position, catalog.creatures.find((creature) => creature.id === 'great-white-shark') ?? neighbour);
  },
  press: (action, frames = 3) => {
    const preset = auditActions[action];
    if (!preset) return;
    injectedFrame = { ...preset };
    injectedFrames = frames;
  },
  sample: () => ({
    speed: player?.currentSpeed ?? 0,
    vx: player?.velocity.x ?? 0,
    vy: player?.velocity.y ?? 0,
    depth: player?.depth ?? 0,
    yaw: player?.yaw ?? 0,
    rigScale: player?.rig.root.scale.x ?? 0,
    hitstop,
    shake,
    bursts: effects?.burstCount ?? 0,
    frames: frameCount,
    photos: photoCountTotal,
    bioTriggers,
    xp: player?.xp ?? 0,
    masteryRank: player?.masteryRank ?? 0,
    profileXp,
    pulses: boostPulses + thrustPulses,
    sfx: audio.sfxCount,
    agents: ecosystem?.agentCount() ?? 0,
    drawCalls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    minGap: ecosystem?.minGap() ?? 0,
    duels: ecosystem?.duelCount() ?? 0,
    guide: ui.isGuideOpen ? 1 : 0,
    paused: state === 'paused' || state === 'guide' ? 1 : 0,
    health: player?.health ?? 0,
    hunger: player?.hunger ?? 0,
    coop: coopEnabled ? 1 : 0,
    p2x: p2Rig ? p2Position.x : 0,
    p2z: p2Rig ? p2Position.z : 0,
    tutorialStep,
    tutorialDone: tutorialDone ? 1 : 0,
  }),
  fish: () => world?.ambientFishSnapshot() ?? [],
  teleport: (x, y, z) => teleportPlayer(x, y, z),
  sprites: () => auditSprites(catalog.creatures),
  rigAudit: () => catalog.creatures.map((def) => auditCreatureRig(def)).filter((issue): issue is NonNullable<typeof issue> => issue !== null),
  runSelfTests: () => {
    const ids = catalog.creatures.map((creature) => creature.id);
    const unique = new Set(ids).size;
    const pos = player?.position;
    const finite = pos ? Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z) : false;
    const bodies = [...new Set(catalog.creatures.map((creature) => creature.body))];
    let rigsValid = true;
    for (const body of bodies) {
      const def = catalog.creatures.find((creature) => creature.body === body);
      if (!def) continue;
      const rig = buildCreature(def);
      rig.root.traverse((object) => {
        if (!Number.isFinite(object.position.x + object.position.y + object.position.z + object.scale.x + object.scale.y + object.scale.z)) rigsValid = false;
      });
      rig.dispose();
    }
    return {
      catalog: { pass: ids.length >= 199 && unique === ids.length, detail: `${ids.length} creatures / ${unique} ids` },
      biology: { pass: catalog.creatures.every((creature) => creature.bioFunctions.length > 0 && creature.bioFunctions.every((id) => Boolean(BIOLOGY[id]))), detail: `${catalog.creatures.length} creatures` },
      playerActive: { pass: Boolean(player), detail: player ? activeDef.name : 'no active player' },
      finiteState: { pass: Boolean(player && finite && Number.isFinite(player.depth) && Number.isFinite(player.currentSpeed)), detail: finite ? 'finite' : 'non-finite' },
      progression: { pass: Boolean(player && player.growthLevel >= 0 && player.growthLevel <= 20 && player.xp >= 0 && player.masteryRank >= 0), detail: player ? `growth ${player.growthLevel} / xp ${player.xp}` : 'no player' },
      bounds: { pass: Boolean(player && Math.abs(player.depth) <= 20000), detail: player ? `depth ${player.depth.toFixed(1)}` : 'no player' },
      rigs: { pass: rigsValid && bodies.length >= 20, detail: `${bodies.length} body plans build and dispose` },
      achievements: { pass: achievements.list().length >= 20, detail: `${achievements.list().filter((item) => item.unlocked).length}/${achievements.list().length} unlocked` },
    };
  },
};
(window as unknown as { __pelagicAudit: PelagicAuditApi }).__pelagicAudit = auditApi;

ui.showMenu();
requestAnimationFrame(frame);
