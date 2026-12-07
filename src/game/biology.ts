import type { CreatureDef } from '../data/types';
import tuningJson from '../data/biology.json';
import feedbackJson from '../data/bio-feedback.json';
import type { BioFeedbackInfo } from '../data/types';

interface BioTuning {
  sense?: number;
  detection?: number;
  camouflage?: number;
  oxygenFactor?: number;
  depthGate?: number;
  speedGate?: number;
  range?: number;
  foodInterval?: number;
  foodBonus?: number;
  shockRange?: number;
  attackRange?: number;
  regenMultiplier?: number;
  bondBonus?: number;
  preyBonus?: number;
  damageMultiplier?: number;
  healRange?: number;
}

const tuning = tuningJson as Record<string, BioTuning>;
export const BIO_FEEDBACK = feedbackJson as Record<string, BioFeedbackInfo>;

export function bioFeedback(id: string): BioFeedbackInfo | undefined {
  return BIO_FEEDBACK[id];
}

export function triggeredBio(def: CreatureDef, ability: string): string {
  const map: Record<string, string> = {
    glow: 'bioluminescence', sonar: 'echolocation', shock: 'electric_organ',
    ink: 'ink', shield: 'countershading', camouflage: 'chromatophores',
  };
  const mapped = map[ability];
  if (mapped && hasBio(def, mapped)) return mapped;
  for (const id of def.bioFunctions) {
    if (BIO_FEEDBACK[id]?.activation === 'active') return id;
  }
  return def.bioFunctions[0] ?? 'lateral_line';
}

function tune(id: string, key: keyof BioTuning, fallback: number): number {
  return tuning[id]?.[key] ?? fallback;
}

export interface BioFunctionInfo {
  name: string;
  description: string;
  glyph: string;
}

export const BIOLOGY: Record<string, BioFunctionInfo> = {
  electroreception: { name: 'Electroreception', description: 'Ampullae of Lorenzini sense the bioelectric fields of hidden prey.', glyph: '⌁' },
  lateral_line: { name: 'Lateral line', description: 'Rows of pores feel water movement and nearby swimming.', glyph: '≈' },
  ram_ventilation: { name: 'Ram ventilation', description: 'Steady swimming forces oxygen-rich water across the gills.', glyph: '➤' },
  countershading: { name: 'Countershading', description: 'Dark above, pale below: a built-in outline breaker.', glyph: '◐' },
  chromatophores: { name: 'Chromatophores', description: 'Neural pigment cells change colour and texture in an instant.', glyph: '✿' },
  ink: { name: 'Ink cloud', description: 'Melanin smoke blinds attackers and warns nearby kin.', glyph: '☁' },
  venom: { name: 'Venom', description: 'Toxins delivered by spine, tentacle or bite.', glyph: '✣' },
  bioluminescence: { name: 'Bioluminescence', description: 'Living light made by cells or symbiotic bacteria.', glyph: '✧' },
  lure: { name: 'Luring esca', description: 'A glowing bacterial lure draws prey close in the dark.', glyph: '⊙' },
  dive_reflex: { name: 'Dive reflex', description: 'Bradycardia and vasoconstriction stretch the oxygen store.', glyph: '♡' },
  echolocation: { name: 'Echolocation', description: 'Sound pulses paint a picture of the surrounding water.', glyph: '◉' },
  lactation: { name: 'Lactation', description: 'Mothers feed their young with rich milk.', glyph: '♒' },
  salt_glands: { name: 'Salt glands', description: 'Special glands flush excess seawater salt.', glyph: '◇' },
  temperature_sex: { name: 'Temperature sex', description: 'Nest warmth decides the sex of the hatchlings.', glyph: '☀' },
  male_pregnancy: { name: 'Male pregnancy', description: 'Males carry developing eggs in a brood pouch.', glyph: '♂' },
  filter_feeding: { name: 'Filter feeding', description: 'Plankton is strained from the water while swimming.', glyph: '⋮' },
  cleaner_symbiosis: { name: 'Cleaner symbiosis', description: 'Parasites are removed in exchange for a safe meal.', glyph: '✚' },
  electric_organ: { name: 'Electric organ', description: 'Modified muscle cells discharge a stunning pulse.', glyph: '⚡' },
  blue_blood: { name: 'Blue blood', description: 'Copper hemocyanin works in cold, oxygen-poor water.', glyph: '●' },
  regeneration: { name: 'Regeneration', description: 'Damaged limbs and tissue grow back.', glyph: '↻' },
  ultraviolet: { name: 'Ultraviolet pattern', description: 'Signals visible to species that see UV light.', glyph: '✴' },
};

export function hasBio(def: CreatureDef, id: string): boolean {
  return def.bioFunctions.includes(id);
}

export function senseBonus(def: CreatureDef): number {
  return (hasBio(def, 'electroreception') ? tune('electroreception', 'sense', 28) : 0)
    + (hasBio(def, 'echolocation') ? tune('echolocation', 'sense', 38) : 0)
    + (hasBio(def, 'lateral_line') ? tune('lateral_line', 'sense', 12) : 0);
}

export function detectionRange(def: CreatureDef): number {
  return hasBio(def, 'countershading') ? tune('countershading', 'detection', 18) : 26;
}

export function oxygenDrainMultiplier(def: CreatureDef, depth: number, speed: number): number {
  let multiplier = 1;
  if (hasBio(def, 'dive_reflex') && depth > tune('dive_reflex', 'depthGate', 55) && speed < tune('dive_reflex', 'speedGate', 4)) {
    multiplier *= tune('dive_reflex', 'oxygenFactor', 0.45);
  }
  if (hasBio(def, 'ram_ventilation') && speed < tune('ram_ventilation', 'speedGate', 2.5)) {
    multiplier *= tune('ram_ventilation', 'oxygenFactor', 1.8);
  }
  if (hasBio(def, 'blue_blood') && depth > tune('blue_blood', 'depthGate', 90)) {
    multiplier *= tune('blue_blood', 'oxygenFactor', 0.82);
  }
  return multiplier;
}

export function camouflageStrength(def: CreatureDef): number {
  return hasBio(def, 'chromatophores') ? tune('chromatophores', 'camouflage', 1)
    : hasBio(def, 'countershading') ? tune('countershading', 'camouflage', 0.45) : 0;
}

export function lureRadius(def: CreatureDef): number {
  return hasBio(def, 'lure') ? tune('lure', 'range', 34) : 0;
}

export function bondGrowthBonus(def: CreatureDef): number {
  return hasBio(def, 'lactation') || hasBio(def, 'male_pregnancy')
    ? Math.max(tune('lactation', 'bondBonus', 1.4), tune('male_pregnancy', 'bondBonus', 1.4)) : 1;
}

export function regenMultiplier(def: CreatureDef): number {
  return hasBio(def, 'regeneration') ? tune('regeneration', 'regenMultiplier', 1.6) : 1;
}

export function venomDamageMultiplier(def: CreatureDef): number {
  return hasBio(def, 'venom') ? tune('venom', 'damageMultiplier', 1.6) : 1;
}

export function shockRange(def: CreatureDef): number {
  return hasBio(def, 'electric_organ') ? tune('electric_organ', 'shockRange', 28) : 16;
}

export function electricAttackRange(def: CreatureDef): number {
  return hasBio(def, 'electric_organ') ? tune('electric_organ', 'attackRange', 7) : 0;
}

export function electroreceptionRange(def: CreatureDef): number {
  return hasBio(def, 'electroreception') ? tune('electroreception', 'detection', 46) : 26;
}

export function electroPreyBonus(def: CreatureDef): number {
  return hasBio(def, 'electroreception') ? tune('electroreception', 'preyBonus', 0.25) : 0;
}

export function lureInterval(): number {
  return tune('lure', 'foodInterval', 0.7);
}

export function filterSpeedGate(def: CreatureDef): number {
  return hasBio(def, 'filter_feeding') ? tune('filter_feeding', 'speedGate', 2) : 2;
}

export function filterFoodBonus(def: CreatureDef): number {
  return hasBio(def, 'filter_feeding') ? tune('filter_feeding', 'foodBonus', 0.2) : 0;
}

export function cleanerHealRange(def: CreatureDef): number {
  return hasBio(def, 'cleaner_symbiosis') ? tune('cleaner_symbiosis', 'healRange', 12) : 12;
}

export function passiveFeeding(def: CreatureDef): boolean {
  return hasBio(def, 'filter_feeding');
}
