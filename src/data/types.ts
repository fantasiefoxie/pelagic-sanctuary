export type Zone = 'reef' | 'open' | 'deep' | 'polar';
export type BodyPlan =
  | 'fish' | 'shark' | 'ray' | 'eel' | 'jelly' | 'squid' | 'octopus'
  | 'crab' | 'shrimp' | 'whale' | 'dolphin' | 'seal' | 'turtle'
  | 'seahorse' | 'starfish' | 'urchin' | 'clam' | 'anemone' | 'worm'
  | 'isopod' | 'penguin';
export type Movement = 'undulate' | 'thunniform' | 'anguilliform' | 'pulsing'
  | 'jet' | 'gliding' | 'paddling' | 'walking' | 'crawling' | 'drifting';
export type Diet = 'carnivore' | 'herbivore' | 'omnivore' | 'plankton' | 'filter' | 'detritivore';
export type Ability = 'none' | 'ink' | 'glow' | 'shock' | 'shield' | 'camouflage' | 'sonar';

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  glyph: string;
}

export interface AchievementView extends AchievementDef {
  unlocked: boolean;
}

export interface CreatureStats {
  health: number;
  stamina: number;
  oxygen: number;
  acceleration: number;
  turnRate: number;
  buoyancy: number;
  sense: number;
  abilityCooldown: number;
}

export interface CreatureBehavior {
  social: number;
  aggression: number;
  curiosity: number;
  territorial: number;
  diel: string;
}

export interface CreatureDef {
  id: string;
  name: string;
  scientific: string;
  group: string;
  body: BodyPlan;
  movement: Movement;
  diet: Diet;
  zone: Zone;
  habitat: string;
  depth: [number, number];
  size: number;
  speed: number;
  traits: string[];
  colors: [string, string, string];
  blurb: string;
  ability: Ability;
  rarity: string;
  popularity: number;
  stats: CreatureStats;
  behavior: CreatureBehavior;
  unlock: number;
  bioFunctions: string[];
  bioNotes: string[];
}

export interface GameplayTuning {
  feel: {
    hitstopEat: number; hitstopDiscover: number; hitstopBond: number; hitstopDamage: number;
    shakeDecay: number; shakeMax: number; shakeScale: number;
  };
  camera: { followRate: number; zoomStep: number; zoomMin: number; zoomMax: number; height: number };
  needs: { hungerDrain: number; surfaceRefill: number; passiveFood: number; restStamina: number };
  movement: {
    speedScale: number; baseSpeed: number; accelerationScale: number;
    turnScale: number; boostScale: number;
  };
  progression: {
    globalTiers: number[];
    creatureRanks: number[];
    xp: Record<'eat' | 'discover' | 'depth' | 'photo' | 'bond' | 'bio', number>;
    rankBonus: number;
  };
}

export interface BioFeedbackInfo {
  activation: 'passive' | 'active' | 'conditional';
  effect: string;
  label: string;
  message: string;
  color: string;
}

export interface Scales {
  pentatonic: number[];
  lydian: number[];
  minorPentatonic: number[];
  roots: Record<Zone, number>;
  bpm: Record<Zone, number>;
}

export interface Catalog {
  version: number;
  worldSeed: number;
  creatures: CreatureDef[];
}

export const ZONE_LABEL: Record<Zone, string> = {
  reef: 'Sunlit reef',
  open: 'Open blue',
  deep: 'Twilight deep',
  polar: 'Polar seas',
};
