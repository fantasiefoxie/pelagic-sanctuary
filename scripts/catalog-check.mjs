#!/usr/bin/env node
/**
 * Catalog integrity check (#79).
 *
 * Reads the plain-JSON catalog data directly (no TypeScript imports):
 *   src/data/creatures.json  { version, worldSeed, creatures: CreatureDef[] }
 *   src/data/biology.json    Record<bioFunctionId, tuning>
 *   src/data/bio-feedback.json  Record<bioFunctionId, BioFeedbackInfo>
 *   src/data/gameplay.json   GameplayTuning
 *   src/game/biology.ts      BIOLOGY display map (keys parsed from source)
 *
 * Bio-function contracts: every referenced id MUST have a BIOLOGY display
 * entry and a bio-feedback entry (runtime lookup paths). A missing
 * biology.json tuning entry is only a WARNING: tune() in biology.ts is
 * designed around per-key fallbacks, and presentational functions
 * (bioluminescence, ink, salt_glands, temperature_sex, ultraviolet) have
 * no tuning consumer by design.
 *
 * Union values below mirror src/data/types.ts exactly (Zone, BodyPlan,
 * Movement, Diet, Ability, CreatureStats). If types.ts changes, update
 * this file in the same change.
 *
 * Exit 0: summary line (+ outlier info + warnings, if any).
 * Exit 1: readable error list. Unreferenced biology keys are warnings,
 * never errors.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'src', 'data');

// --- Unions mirrored from src/data/types.ts -------------------------------
const ZONES = new Set(['reef', 'open', 'deep', 'polar']);
const BODY_PLANS = new Set([
  'fish', 'shark', 'ray', 'eel', 'jelly', 'squid', 'octopus',
  'crab', 'shrimp', 'whale', 'dolphin', 'seal', 'turtle',
  'seahorse', 'starfish', 'urchin', 'clam', 'anemone', 'worm',
  'isopod', 'penguin',
]);
const MOVEMENTS = new Set([
  'undulate', 'thunniform', 'anguilliform', 'pulsing',
  'jet', 'gliding', 'paddling', 'walking', 'crawling', 'drifting',
]);
const DIETS = new Set(['carnivore', 'herbivore', 'omnivore', 'plankton', 'filter', 'detritivore']);
const ABILITIES = new Set(['none', 'ink', 'glow', 'shock', 'shield', 'camouflage', 'sonar']);
const STAT_KEYS = [
  'health', 'stamina', 'oxygen', 'acceleration',
  'turnRate', 'buoyancy', 'sense', 'abilityCooldown',
];

// The Movement union in types.ts has no sessile member: every listed
// movement (including 'drifting') is a locomotion mode, so speed must
// be > 0 for every creature today. If a sessile movement is ever added
// to the union, add it here and it becomes an explicit speed-0 exemption.
const SESSILE_MOVEMENTS = new Set();

// Depth is in metres. 11000 m covers the Mariana Trench (~10935 m)
// with a small margin; anything deeper is a data error, not a creature.
const MAX_DEPTH = 11000;

const errors = [];
const warnings = [];
const speedExemptions = [];

function readJson(fileName) {
  const file = path.join(DATA_DIR, fileName);
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (cause) {
    errors.push(`${fileName}: cannot read/parse JSON (${cause.message})`);
    return null;
  }
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function checkUnion(label, value, allowed, where) {
  if (!allowed.has(value)) {
    errors.push(`${where}: ${label} ${JSON.stringify(value)} is not one of {${[...allowed].join(', ')}}`);
  }
}

const creaturesJson = readJson('creatures.json');
const biologyJson = readJson('biology.json');
const gameplayJson = readJson('gameplay.json');

const creatures = Array.isArray(creaturesJson?.creatures) ? creaturesJson.creatures : null;
if (creaturesJson && !creatures) {
  errors.push('creatures.json: expected an object with a "creatures" array');
}
if (creatures && creatures.length === 0) {
  errors.push('creatures.json: "creatures" array is empty');
}
const biology = (biologyJson && typeof biologyJson === 'object' && !Array.isArray(biologyJson))
  ? biologyJson
  : null;
if (biologyJson && !biology) {
  errors.push('biology.json: expected a JSON object keyed by bioFunction id');
}

const feedbackJson = readJson('bio-feedback.json');
const feedback = (feedbackJson && typeof feedbackJson === 'object' && !Array.isArray(feedbackJson))
  ? feedbackJson
  : null;
if (feedbackJson && !feedback) {
  errors.push('bio-feedback.json: expected a JSON object keyed by bioFunction id');
}

// BIOLOGY display-map keys, parsed from src/game/biology.ts source:
// lines of the form `  <id>: { name: '...', ... }` inside the BIOLOGY record.
const displayKeys = new Set();
try {
  const biologyTs = readFileSync(path.join(ROOT, 'src', 'game', 'biology.ts'), 'utf8');
  for (const match of biologyTs.matchAll(/^ {2}([a-z_]+): \{ name:/gm)) displayKeys.add(match[1]);
  if (displayKeys.size === 0) errors.push('biology.ts: could not parse any BIOLOGY display entries');
} catch (cause) {
  errors.push(`biology.ts: cannot read BIOLOGY display map (${cause.message})`);
}

// --- gameplay.json: light structural sanity (sections + finite numbers) ---
if (gameplayJson && typeof gameplayJson === 'object') {
  for (const section of ['feel', 'camera', 'needs', 'movement', 'progression']) {
    if (!gameplayJson[section] || typeof gameplayJson[section] !== 'object') {
      errors.push(`gameplay.json: missing "${section}" section`);
    }
  }
  const nonFinite = [];
  (function walk(value, at) {
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) nonFinite.push(at);
    } else if (Array.isArray(value)) {
      value.forEach((item, i) => walk(item, `${at}[${i}]`));
    } else if (value && typeof value === 'object') {
      for (const [key, item] of Object.entries(value)) walk(item, `${at}.${key}`);
    }
  })(gameplayJson, 'gameplay');
  for (const at of nonFinite) errors.push(`gameplay.json: ${at} is not finite`);
  const camera = gameplayJson.camera;
  if (isFiniteNumber(camera?.zoomMin) && isFiniteNumber(camera?.zoomMax) && !(camera.zoomMin < camera.zoomMax)) {
    errors.push(`gameplay.json: camera.zoomMin (${camera.zoomMin}) must be < camera.zoomMax (${camera.zoomMax})`);
  }
  const tiers = gameplayJson.progression?.globalTiers;
  if (Array.isArray(tiers)) {
    for (let i = 1; i < tiers.length; i += 1) {
      if (!(tiers[i] > tiers[i - 1])) {
        errors.push(`gameplay.json: progression.globalTiers must be strictly ascending (index ${i}: ${tiers[i - 1]} then ${tiers[i]})`);
        break;
      }
    }
  }
}

// --- creatures --------------------------------------------------------------
const referencedBio = new Set();
const missingDisplayRefs = new Map(); // bioFunction id -> creature ids referencing it
const missingFeedbackRefs = new Map();
const missingTuningRefs = new Map();

if (creatures) {
  const seenIds = new Map(); // id -> first index
  creatures.forEach((creature, index) => {
    const rawId = typeof creature?.id === 'string' && creature.id.trim() !== '' ? creature.id : null;
    const where = rawId ? `creature "${rawId}"` : `creature at index ${index}`;
    if (!rawId) {
      errors.push(`${where}: id must be a non-empty string`);
    } else if (seenIds.has(rawId)) {
      errors.push(`${where}: duplicate id (first seen at index ${seenIds.get(rawId)})`);
    } else {
      seenIds.set(rawId, index);
    }
    if (!creature || typeof creature !== 'object') {
      errors.push(`${where}: entry is not an object`);
      return;
    }

    if (typeof creature.name !== 'string' || creature.name.trim() === '') {
      errors.push(`${where}: name must be a non-empty string`);
    }
    if (typeof creature.scientific !== 'string' || creature.scientific.trim() === '') {
      errors.push(`${where}: scientific must be a non-empty string`);
    }

    checkUnion('zone', creature.zone, ZONES, where);
    checkUnion('body', creature.body, BODY_PLANS, where);
    checkUnion('movement', creature.movement, MOVEMENTS, where);
    checkUnion('diet', creature.diet, DIETS, where);
    checkUnion('ability', creature.ability, ABILITIES, where);

    // Stats: every CreatureStats field must be a finite number > 0.
    if (!creature.stats || typeof creature.stats !== 'object') {
      errors.push(`${where}: stats must be an object`);
    } else {
      for (const key of STAT_KEYS) {
        const value = creature.stats[key];
        if (!isFiniteNumber(value) || value <= 0) {
          errors.push(`${where}: stats.${key} must be a finite number > 0 (got ${JSON.stringify(value)})`);
        }
      }
    }

    if (!isFiniteNumber(creature.size) || creature.size <= 0) {
      errors.push(`${where}: size must be a finite number > 0 (got ${JSON.stringify(creature.size)})`);
    }

    // Speed: > 0 unless the movement is sessile-type (see SESSILE_MOVEMENTS).
    if (!isFiniteNumber(creature.speed)) {
      errors.push(`${where}: speed must be a finite number (got ${JSON.stringify(creature.speed)})`);
    } else if (creature.speed <= 0) {
      if (isSessileMovement(creature.movement)) {
        speedExemptions.push(where);
      } else {
        errors.push(`${where}: speed must be > 0 for movement ${JSON.stringify(creature.movement)} (got ${creature.speed}); not a sessile movement`);
      }
    }

    // Depth: [min, max] in metres, ordered, within sane bounds.
    const depth = creature.depth;
    if (!Array.isArray(depth) || depth.length !== 2 || !depth.every(isFiniteNumber)) {
      errors.push(`${where}: depth must be a [min, max] pair of finite numbers (got ${JSON.stringify(depth)})`);
    } else {
      if (depth[0] > depth[1]) {
        errors.push(`${where}: depth[0] (${depth[0]}) must be <= depth[1] (${depth[1]})`);
      }
      if (depth[0] < 0 || depth[1] < 0) {
        errors.push(`${where}: depth values must be >= 0 (got [${depth[0]}, ${depth[1]}])`);
      }
      if (depth[0] > MAX_DEPTH || depth[1] > MAX_DEPTH) {
        errors.push(`${where}: depth must be within [0, ${MAX_DEPTH}] metres (got [${depth[0]}, ${depth[1]}])`);
      }
    }

    if (!isFiniteNumber(creature.popularity)) {
      errors.push(`${where}: popularity must be a finite number (got ${JSON.stringify(creature.popularity)})`);
    }

    // Bio functions: non-empty; display + feedback entries are errors if
    // missing, tuning entries are warnings (tune() fallbacks by design).
    if (!Array.isArray(creature.bioFunctions) || creature.bioFunctions.length === 0) {
      errors.push(`${where}: bioFunctions must be a non-empty array`);
    } else {
      const record = (map, bioId) => {
        if (!map.has(bioId)) map.set(bioId, []);
        map.get(bioId).push(rawId ?? `index ${index}`);
      };
      for (const bioId of creature.bioFunctions) {
        referencedBio.add(bioId);
        if (displayKeys.size > 0 && !displayKeys.has(bioId)) record(missingDisplayRefs, bioId);
        if (feedback && !Object.hasOwn(feedback, bioId)) record(missingFeedbackRefs, bioId);
        if (biology && !Object.hasOwn(biology, bioId)) record(missingTuningRefs, bioId);
      }
    }
  });

  // Grouped by missing id so the report stays readable.
  for (const [bioId, ids] of [...missingDisplayRefs.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    errors.push(`biology.ts BIOLOGY: bioFunction "${bioId}" is referenced by ${ids.length} creature(s) but has no display entry: ${ids.join(', ')}`);
  }
  for (const [bioId, ids] of [...missingFeedbackRefs.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    errors.push(`bio-feedback.json: bioFunction "${bioId}" is referenced by ${ids.length} creature(s) but has no feedback entry: ${ids.join(', ')}`);
  }
  for (const [bioId, ids] of [...missingTuningRefs.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    warnings.push(`biology.json: no tuning entry for "${bioId}" (referenced by ${ids.length} creature(s): ${ids.join(', ')}) — tune() fallbacks apply (presentational function)`);
  }

  if (biology) {
    for (const key of Object.keys(biology)) {
      if (!referencedBio.has(key)) {
        warnings.push(`biology.json: key "${key}" is not referenced by any creature`);
      }
    }
  }
}

function isSessileMovement(movement) {
  return SESSILE_MOVEMENTS.has(movement);
}

// --- Outlier report (info only, never fails the check) ----------------------
function outlierLines(creaturesList, key) {
  const finite = creaturesList.filter((c) => isFiniteNumber(c?.[key]));
  if (finite.length === 0) return [`  ${key}: no finite values`];
  const values = finite.map((c) => c[key]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const atMin = finite.filter((c) => c[key] === min).map((c) => c.id);
  const atMax = finite.filter((c) => c[key] === max).map((c) => c.id);
  return [
    `  ${key} min ${min}: ${atMin.join(', ')}`,
    `  ${key} max ${max}: ${atMax.join(', ')}`,
  ];
}

if (creatures && creatures.length > 0) {
  console.log('Outliers (info):');
  for (const line of [...outlierLines(creatures, 'speed'), ...outlierLines(creatures, 'size')]) {
    console.log(line);
  }
  const zeroSpeed = creatures.filter((c) => c?.speed === 0);
  if (speedExemptions.length > 0) {
    console.log(`Speed-0 exemptions (sessile movement): ${speedExemptions.join(', ')}`);
  } else {
    console.log(`Speed-0 exemptions: none (no creature has speed 0; ${zeroSpeed.length} with speed === 0; Movement union has no sessile member)`);
  }
}

if (warnings.length > 0) {
  console.log(`Warnings (${warnings.length}):`);
  for (const warning of warnings) console.log(`  - ${warning}`);
}

const creatureCount = creatures?.length ?? 0;
const biologyCount = biology ? Object.keys(biology).length : 0;

if (errors.length > 0) {
  console.error(`catalog-check: FAILED with ${errors.length} error(s) (${creatureCount} creatures, ${biologyCount} biology entries, ${warnings.length} warning(s)):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exitCode = 1;
} else {
  console.log(`catalog-check: OK — ${creatureCount} creatures validated against ${biologyCount} biology entries and gameplay.json (${warnings.length} warning(s))`);
}
