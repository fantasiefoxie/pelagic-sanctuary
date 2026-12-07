import * as THREE from 'three';
import type { InputFrame } from '../core/input';
import gameplayJson from '../data/gameplay.json';
import type { CreatureDef, GameplayTuning } from '../data/types';
import type { OceanWorld } from './world';
import { buildCreature, type CreatureRig } from './creature';
import { clamp, clamp01, damp } from '../util/math';
import { camouflageStrength, filterFoodBonus, filterSpeedGate, oxygenDrainMultiplier, passiveFeeding, regenMultiplier } from './biology';

const tune = gameplayJson as GameplayTuning;

export interface FoodTarget {
  nutrition: number;
  name: string;
}

export interface EatSource {
  consumeNear(position: THREE.Vector3, radius: number, def: CreatureDef, speed: number): FoodTarget | null;
}

export interface PlayerSnapshot {
  health: number;
  maxHealth: number;
  oxygen: number;
  maxOxygen: number;
  stamina: number;
  maxStamina: number;
  hunger: number;
  growth: number;
  growthLevel: number;
  xp: number;
  masteryRank: number;
  speed: number;
  depth: number;
  abilityReady: number;
  stress: number;
  breathing: string;
}

export class Player {
  readonly rig: CreatureRig;
  readonly group = new THREE.Group();
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  health: number;
  maxHealth: number;
  oxygen: number;
  maxOxygen: number;
  stamina: number;
  maxStamina: number;
  hunger = 78;
  invuln = 0;
  growth = 0;
  growthLevel = 0;
  stress = 0;
  abilityTimer = 0;
  activeAbility = '';
  abilityDuration = 0;
  private speed = 0;
  private bobPhase = 0;
  private lastEat = 0;
  private baseScale = 1;
  private abilityLight: THREE.PointLight;
  private shieldMesh: THREE.Mesh;
  private sonarMesh: THREE.Mesh;
  private shadowMesh: THREE.Mesh;
  private isAirBreather: boolean;
  private preferredDepth: number;
  private baseHealth: number;
  private baseStamina: number;
  private worldRef: OceanWorld;
  xp = 0;
  masteryRank = 0;

  constructor(readonly def: CreatureDef, world: OceanWorld, progress?: { growth: number; growthLevel: number; xp: number }) {
    this.worldRef = world;
    this.baseHealth = def.stats.health;
    this.baseStamina = def.stats.stamina;
    this.rig = buildCreature(def);
    this.group.add(this.rig.root);

    this.abilityLight = new THREE.PointLight('#8fe8cf', 0, 34, 2);
    this.shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 16, 12),
      new THREE.MeshBasicMaterial({ color: '#9fe8dc', transparent: true, opacity: 0.14, side: THREE.BackSide, depthWrite: false }),
    );
    this.sonarMesh = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.045, 6, 32),
      new THREE.MeshBasicMaterial({ color: '#bff4e8', transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.sonarMesh.rotation.x = Math.PI / 2;
    this.shadowMesh = new THREE.Mesh(
      new THREE.CircleGeometry(1, 20),
      new THREE.MeshBasicMaterial({ color: '#061c22', transparent: true, opacity: 0.2, depthWrite: false }),
    );
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shieldMesh.visible = false;
    this.sonarMesh.visible = false;
    this.group.add(this.abilityLight, this.shieldMesh, this.sonarMesh, this.shadowMesh);
    this.maxHealth = def.stats.health;
    this.maxStamina = def.stats.stamina;
    this.maxOxygen = def.stats.oxygen;
    this.health = this.maxHealth;
    this.stamina = this.maxStamina;
    this.oxygen = this.maxOxygen;
    this.isAirBreather = def.traits.includes('air-breather');
    if (progress) {
      const level = clamp(Math.floor(progress.growthLevel), 0, 20);
      this.growthLevel = level;
      this.growth = clamp(progress.growth, 0, 100 + level * 90);
      this.xp = Math.max(0, progress.xp);
      this.maxHealth += level * 6;
      this.maxStamina += level * 4;
      this.health = this.maxHealth;
      this.stamina = this.maxStamina;
      this.updateMastery();
    }
    this.preferredDepth = (def.depth[0] + Math.min(def.depth[1], 160)) * 0.42;
    const spawn = def.zone === 'polar' ? [0, -380]
      : def.zone === 'deep' ? [410, 60]
        : def.zone === 'open' ? [250, 40]
          : [0, 0];
    this.position.set(spawn[0], -Math.max(4, Math.min(70, this.preferredDepth)), spawn[1]);
    this.position.y = Math.max(world.heightAt(spawn[0], spawn[1]) + 3, this.position.y);
    this.group.position.copy(this.position);
    this.baseScale = clamp(def.size * 0.55 + 0.35, 0.45, 2.6);
    this.rig.setScale(this.baseScale * (1 + this.growthLevel * 0.05));
  }

  get currentSpeed(): number {
    return this.speed;
  }

  get depth(): number {
    return Math.max(0, -this.position.y);
  }

  get isAirBreathing(): boolean {
    return this.isAirBreather;
  }

  update(dt: number, input: InputFrame, world: OceanWorld, eatSource: EatSource, onEat: (food: FoodTarget) => void, onDamage: (amount: number) => void): void {
    const def = this.def;
    const safeDt = Math.min(dt, 0.05);
    this.bobPhase += safeDt;
    this.abilityTimer = Math.max(0, this.abilityTimer - safeDt);
    this.abilityDuration = Math.max(0, this.abilityDuration - safeDt);
    this.invuln = Math.max(0, this.invuln - safeDt);
    this.group.visible = this.invuln <= 0 || Math.floor(this.invuln * 12) % 2 === 0;
    if (this.abilityDuration === 0) this.activeAbility = '';

    this.yaw += input.moveX * def.stats.turnRate * safeDt * tune.movement.turnScale;
    this.pitch = clamp(this.pitch - input.lookY, -0.75, 0.75);
    if (input.ascend) this.pitch = clamp(this.pitch + safeDt * 0.8, -0.75, 0.75);
    if (input.descend) this.pitch = clamp(this.pitch - safeDt * 0.8, -0.75, 0.75);
    this.pitch = damp(this.pitch, input.ascend || input.descend ? this.pitch : this.pitch * 0.985, 1.2, safeDt);
    this.yaw += input.lookX;

    const style = this.styleModifiers();
    const thrust = clamp01(Math.abs(input.moveY)) * (input.moveY < 0 ? 0.42 : 1);
    const boosting = input.boost && this.stamina > 8 && thrust > 0.1;
    let rhythm = 1;
    if (def.movement === 'pulsing') rhythm = 0.32 + Math.pow(Math.max(0, Math.sin(this.bobPhase * 3.1)), 2) * 1.5;
    if (def.movement === 'jet') rhythm = 0.5 + Math.max(0, Math.sin(this.bobPhase * 2.2)) * 0.75 + (this.abilityDuration > 0 ? 0.7 : 0);
    if (def.movement === 'drifting') rhythm = 0.7 + Math.sin(this.bobPhase * 0.8) * 0.3;
    const targetSpeed = (def.speed * tune.movement.speedScale + tune.movement.baseSpeed) * style.cruise * rhythm * (0.14 + thrust * 0.86) * (boosting ? style.boost : 1) * (this.oxygen < this.maxOxygen * 0.25 ? 0.65 : 1);
    this.speed = damp(this.speed, Math.max(0, targetSpeed), def.stats.acceleration / tune.movement.accelerationScale, safeDt);
    if (boosting) this.stamina = Math.max(0, this.stamina - safeDt * (13 - def.speed * 5));
    else this.stamina = Math.min(this.maxStamina, this.stamina + safeDt * (def.movement === 'thunniform' && thrust > 0.3 ? 9 : 6.5));
    if (thrust < 0.1 && this.speed < 0.8) this.stamina = Math.min(this.maxStamina, this.stamina + safeDt * tune.needs.restStamina);

    const forward = new THREE.Vector3(Math.cos(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.sin(this.yaw) * Math.cos(this.pitch));
    const current = world.currentAt(this.position.x, this.position.z, world.time);
    const desired = forward.multiplyScalar(this.speed).add(current);
    this.velocity.x = damp(this.velocity.x, desired.x, 3.2, safeDt);
    const verticalInput = clamp((input.verticalAxis ?? 0) + (input.ascend ? 1 : 0) - (input.descend ? 1 : 0), -1, 1);
    this.velocity.y = damp(this.velocity.y, desired.y + verticalInput * 3.4 + style.buoyancy, 2.4, safeDt);
    this.velocity.z = damp(this.velocity.z, desired.z, 3.2, safeDt);
    this.position.addScaledVector(this.velocity, safeDt);

    const floor = world.heightAt(this.position.x, this.position.z) + 1.4;
    if (this.position.y < floor) {
      this.position.y = floor;
      this.velocity.y = Math.max(0, this.velocity.y);
    }
    const ceiling = -0.8 + world.tideY;
    if (this.position.y > ceiling) {
      this.position.y = ceiling;
      this.velocity.y = Math.min(0, this.velocity.y);
    }

    this.group.position.copy(this.position);
    this.rig.root.rotation.y = this.yaw;
    this.rig.root.rotation.z = damp(this.rig.root.rotation.z, -input.moveX * 0.28, 5, safeDt);
    this.rig.root.rotation.x = this.pitch * 0.45;
    this.group.position.y += Math.sin(this.bobPhase * 1.8) * 0.06;

    this.applyBiology(safeDt, world, thrust);

    this.lastEat += safeDt;
    if (input.eat && this.lastEat > 0.35) {
      this.lastEat = 0;
      const food = eatSource.consumeNear(this.position, 3.2 + def.size * 0.9, def, this.speed);
      if (food) {
        this.hunger = Math.min(100, this.hunger + food.nutrition);
        this.growth += food.nutrition * 0.4;
        this.health = Math.min(this.maxHealth, this.health + food.nutrition * 0.18);
        if (this.growth > 100 + this.growthLevel * 90 && this.growthLevel < 20) {
          this.growthLevel += 1;
          this.maxHealth += 6;
          this.maxStamina += 4;
          this.health = this.maxHealth;
        }
        onEat(food);
      }
    }
    if (input.ability && this.abilityTimer <= 0) {
      this.abilityTimer = def.stats.abilityCooldown;
      this.activeAbility = def.ability;
      this.abilityDuration = def.ability === 'camouflage' ? 7 : def.ability === 'shield' ? 6 : 3.2;
    }
    if (this.hunger <= 0 || this.oxygen <= 0) {
      onDamage(safeDt * (this.oxygen <= 0 ? 9 : 3));
    }
    this.rig.setGlow(def.traits.includes('bioluminescent') ? world.night * 0.75 : (this.activeAbility === 'glow' ? 1 : 0));
    this.rig.setScale(this.baseScale * (1 + this.growthLevel * 0.05));
    this.rig.setTransparency(this.activeAbility === 'camouflage' ? Math.max(0.25, camouflageStrength(def)) : 0);
    const glowing = def.traits.includes('bioluminescent') || this.activeAbility === 'glow' || this.activeAbility === 'shock';
    this.abilityLight.intensity = glowing ? 6 + world.night * 10 + (this.activeAbility ? 10 : 0) : 0;
    this.abilityLight.color.set(this.activeAbility === 'shock' ? '#9ad8ff' : '#8fe8cf');
    const seabed = world.heightAt(this.position.x, this.position.z);
    this.shadowMesh.position.set(0, seabed - this.position.y + 0.15, 0);
    const altitude = clamp(this.position.y - seabed, 0, 40);
    this.shadowMesh.scale.setScalar(this.baseScale * (1.1 + altitude * 0.05));
    (this.shadowMesh.material as THREE.MeshBasicMaterial).opacity = clamp(0.24 - altitude * 0.004, 0.03, 0.24);
    this.shieldMesh.visible = this.activeAbility === 'shield';
    this.shieldMesh.scale.setScalar(this.baseScale * (1 + this.growthLevel * 0.05) * 1.8);
    this.sonarMesh.visible = this.activeAbility === 'sonar';
    if (this.sonarMesh.visible) {
      const progress = 1 - clamp01(this.abilityDuration / Math.max(0.1, def.stats.abilityCooldown));
      this.sonarMesh.scale.setScalar(2 + progress * 16);
      (this.sonarMesh.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - progress);
    }
  }

  private styleModifiers(): { cruise: number; boost: number; buoyancy: number } {
    switch (this.def.movement) {
      case 'thunniform': return { cruise: 1.18, boost: 1.75, buoyancy: 0 };
      case 'anguilliform': return { cruise: 0.82, boost: 1.5, buoyancy: -0.02 };
      case 'pulsing': return { cruise: 0.55, boost: 2.1, buoyancy: 0.16 };
      case 'jet': return { cruise: 0.7, boost: 2.3, buoyancy: 0.05 };
      case 'gliding': return { cruise: 0.95, boost: 1.35, buoyancy: 0.11 };
      case 'paddling': return { cruise: 0.88, boost: 1.5, buoyancy: this.isAirBreather ? 0.06 : 0 };
      case 'walking':
      case 'crawling': return { cruise: 0.42, boost: 1.2, buoyancy: -0.22 };
      case 'drifting': return { cruise: 0.35, boost: 1.4, buoyancy: 0.09 };
      default: return { cruise: 0.9, boost: 1.6, buoyancy: 0 };
    }
  }

  private applyBiology(dt: number, world: OceanWorld, thrust: number): void {
    const def = this.def;
    const surface = this.position.y > -3.2;
    const nearFloor = this.position.y - world.heightAt(this.position.x, this.position.z) < 6;
    const depthRange = clamp01((this.depth - def.depth[0]) / Math.max(1, def.depth[1] - def.depth[0]));
    const cold = world.zone === 'polar';
    let tolerance = 1;
    if (depthRange > 1) tolerance -= (depthRange - 1) * 0.85;
    if (cold && !def.traits.includes('cold-adapted')) tolerance -= 0.35;
    if (!cold && def.zone === 'polar') tolerance -= 0.1;
    tolerance = clamp(tolerance, 0.1, 1);
    this.stress = damp(this.stress, 1 - tolerance, 2, dt);

    const bioDrain = oxygenDrainMultiplier(def, this.depth, this.speed);
    if (this.isAirBreather) {
      this.oxygen = surface
        ? Math.min(this.maxOxygen, this.oxygen + dt * tune.needs.surfaceRefill)
        : Math.max(0, this.oxygen - dt * (1.2 + this.speed * 0.035) * bioDrain);
    } else {
      const ram = def.movement === 'thunniform' ? (thrust > 0.35 ? 9 : -3) : 5.5;
      this.oxygen = clamp(this.oxygen + dt * (ram * bioDrain - (1 - tolerance) * 7), 0, this.maxOxygen);
    }
    this.hunger = clamp(this.hunger - dt * (tune.needs.hungerDrain + this.speed * 0.006), 0, 100);

    if (passiveFeeding(def) || def.diet === 'filter' || def.diet === 'plankton') {
      if (thrust > 0.2 && this.speed > filterSpeedGate(def)) {
        this.hunger = Math.min(100, this.hunger + dt * (tune.needs.passiveFood + filterFoodBonus(def) * 4));
      }
    }
    if (def.traits.includes('benthic') && nearFloor) {
      this.stamina = Math.min(this.maxStamina, this.stamina + dt * 2);
      this.hunger = Math.max(0, this.hunger - dt * 0.4);
    }
    const healthy = this.hunger > 35 && this.oxygen > this.maxOxygen * 0.35 && this.stress < 0.4;
    const regen = 1.4 * regenMultiplier(def);
    this.health = clamp(this.health + dt * (healthy ? regen : -0.5 * (1 + this.stress)), 0, this.maxHealth);
  }

  damage(amount: number): void {
    if (this.invuln > 0 || this.health <= 0) return;
    const reduction = this.activeAbility === 'shield' ? 0.18 : 1;
    const armor = this.def.traits.includes('armored') ? 0.7 : 1;
    this.health = clamp(this.health - amount * reduction * armor, 0, this.maxHealth);
    this.invuln = 0.75;
    this.velocity.addScaledVector(new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), -5);
    this.velocity.y += 1.5;
  }

  escapeBurst(): void {
    const forward = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.velocity.addScaledVector(forward, 8);
    this.velocity.y += 2.5;
    this.stamina = Math.max(0, this.stamina - 8);
  }

  private updateMastery(): void {
    let rank = 0;
    for (const [index, threshold] of tune.progression.creatureRanks.entries()) {
      if (this.xp >= threshold) rank = index;
    }
    this.masteryRank = rank;
  }

  addXp(amount: number): boolean {
    const before = this.masteryRank;
    this.xp += Math.max(0, amount);
    this.updateMastery();
    return this.masteryRank > before;
  }

  applyProgress(growth: number, growthLevel: number): void {
    const level = clamp(Math.floor(growthLevel), 0, 20);
    const bonusHealth = level * 6 - this.growthLevel * 6;
    const bonusStamina = level * 4 - this.growthLevel * 4;
    this.growthLevel = level;
    this.growth = clamp(growth, 0, 100 + level * 90);
    this.maxHealth = this.baseHealth + level * 6;
    this.maxStamina = this.baseStamina + level * 4;
    this.health = Math.min(this.maxHealth, this.health + Math.max(0, bonusHealth));
    this.stamina = Math.min(this.maxStamina, this.stamina + Math.max(0, bonusStamina));
    this.rig.setScale(this.baseScale * (1 + level * 0.05));
  }

  reset(): void {
    this.maxHealth = this.baseHealth + this.growthLevel * 6;
    this.maxStamina = this.baseStamina + this.growthLevel * 4;
    this.health = this.maxHealth;
    this.maxOxygen = this.def.stats.oxygen;
    this.oxygen = this.maxOxygen;
    this.stamina = this.maxStamina;
    this.hunger = 78;
    this.invuln = 1.2;
    this.stress = 0;
    this.abilityTimer = 0;
    this.abilityDuration = 0;
    this.activeAbility = '';
    this.pitch = 0;
    this.position.y = Math.max(this.worldRef.heightAt(this.position.x, this.position.z) + 4, -12);
    this.velocity.set(0, 0, 0);
    this.speed = 0;
    this.rig.setTransparency(0);
  }

  snapshot(): PlayerSnapshot {
    const breathing = this.isAirBreather
      ? this.position.y > -3.2 ? 'Breathing air' : 'Holding breath'
      : this.def.movement === 'thunniform' ? (this.speed > 3 ? 'Ram ventilating' : 'Needs a current') : 'Extracting oxygen';
    return {
      health: this.health,
      maxHealth: this.maxHealth,
      oxygen: this.oxygen,
      maxOxygen: this.maxOxygen,
      stamina: this.stamina,
      maxStamina: this.maxStamina,
      hunger: this.hunger,
      growth: this.growth,
      growthLevel: this.growthLevel,
      xp: this.xp,
      masteryRank: this.masteryRank,
      speed: this.speed,
      depth: this.depth,
      abilityReady: 1 - clamp01(this.abilityTimer / Math.max(0.1, this.def.stats.abilityCooldown)),
      stress: this.stress,
      breathing,
    };
  }

  save(): { id: string; growth: number; growthLevel: number; xp: number } {
    return {
      id: this.def.id,
      growth: this.growth,
      growthLevel: this.growthLevel,
      xp: this.xp,
    };
  }

  dispose(): void {
    this.rig.dispose();
    this.shieldMesh.geometry.dispose();
    (this.shieldMesh.material as THREE.Material).dispose();
    this.sonarMesh.geometry.dispose();
    (this.sonarMesh.material as THREE.Material).dispose();
    this.shadowMesh.geometry.dispose();
    (this.shadowMesh.material as THREE.Material).dispose();
    this.group.clear();
  }
}
