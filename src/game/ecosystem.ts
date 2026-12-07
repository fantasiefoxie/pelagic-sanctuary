import * as THREE from 'three';
import { FleeBehavior, SeekBehavior, Vehicle, Vector3 as YukaVector } from 'yuka';
import { Rng, hashString } from '../core/rng';
import type { Catalog, CreatureDef, Diet, Zone } from '../data/types';
import type { OceanWorld } from './world';
import type { Player } from './player';
import { buildCreature, type CreatureRig } from './creature';
import { clamp, clamp01, damp, lerp } from '../util/math';
import type { FoodTarget } from './player';
import { cleanerHealRange, detectionRange, electricAttackRange, electroPreyBonus, hasBio, lureInterval, lureRadius, shockRange, venomDamageMultiplier } from './biology';

interface Agent {
  uid: string;
  def: CreatureDef;
  rig: CreatureRig;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  heading: number;
  speed: number;
  radius: number;
  health: number;
  duelTimer: number;
  duelCooldown: number;
  duelTargetId: string;
  escapeBoost: number;
  cachedPrey: Agent | null;
  cachedThreat: Agent | null;
  /** Last steering vector/speedScale computed for this agent (#3 half-rate reuse). */
  cachedSteer: THREE.Vector3;
  cachedSpeedScale: number;
  steerReady: boolean;
  wander: THREE.Vector3;
  wanderTimer: number;
  alert: number;
  attackTimer: number;
  seen: boolean;
  dead: boolean;
  vehicle: Vehicle;
  seek: SeekBehavior;
  flee: FleeBehavior;
  yukaTarget: YukaVector;
}

function createBrain(def: CreatureDef, position: THREE.Vector3): Pick<Agent, 'vehicle' | 'seek' | 'flee' | 'yukaTarget'> {
  const vehicle = new Vehicle();
  vehicle.position.set(position.x, position.y, position.z);
  vehicle.maxSpeed = def.speed * 7 + 1.5;
  vehicle.maxForce = 18 + def.speed * 8;
  vehicle.mass = 1;
  return {
    vehicle,
    seek: new SeekBehavior(),
    flee: new FleeBehavior(),
    yukaTarget: new YukaVector(position.x, position.y, position.z),
  };
}

function agentRadius(def: CreatureDef): number {
  const wide = def.body === 'ray' || def.body === 'whale' ? 1.25 : 1;
  return clamp((0.5 + def.size * 0.55) * wide, 0.55, 2.4);
}

type FoodType = 'plankton' | 'algae' | 'detritus' | 'prey' | 'pearl';

interface FoodItem {
  position: THREE.Vector3;
  type: FoodType;
  nutrition: number;
  active: boolean;
  timer: number;
  phase: number;
}

const FOOD_COLOR: Record<FoodType, string> = {
  plankton: '#bff3d6',
  algae: '#7fd39a',
  detritus: '#e2cf9d',
  prey: '#f0b39d',
  pearl: '#f6f1e2',
};

export class Ecosystem {
  readonly group = new THREE.Group();
  private agents: Agent[] = [];
  private agentSeq = 0;
  private frameCount = 0;
  private playerDuelCooldown = 0;
  private foods: FoodItem[] = [];
  private foodMesh: THREE.InstancedMesh;
  private foodGeometry: THREE.IcosahedronGeometry;
  private foodMaterial: THREE.MeshStandardMaterial;
  private rng: Rng;
  private catalog: CreatureDef[];
  private byZone: Record<Zone, CreatureDef[]>;
  private accumulator = 0;
  private initialSpawns = 0;
  private foodsSeeded = false;
  private scratch = new THREE.Object3D();
  // Reused steering/overlap scratches: each is written and fully consumed within
  // a single agent iteration and never stored/returned beyond it.
  private steerScratch = new THREE.Vector3();
  private wanderOffsetScratch = new THREE.Vector3();
  private flockCenterScratch = new THREE.Vector3();
  private flockAlignmentScratch = new THREE.Vector3();
  private separationScratch = new THREE.Vector3();
  private currentScratch = new THREE.Vector3();
  private overlapDeltaScratch = new THREE.Vector3();
  private overlapAwayScratch = new THREE.Vector3();
  private foodColorScratch = new THREE.Color();
  private inkCloud: THREE.Mesh;
  private inkLife = 0;
  private lureTimer = 0;

  constructor(catalog: Catalog, world: OceanWorld, seed: number) {
    this.rng = new Rng(seed ^ hashString('ecosystem'));
    this.catalog = catalog.creatures;
    this.byZone = { reef: [], open: [], deep: [], polar: [] };
    for (const def of this.catalog) this.byZone[def.zone].push(def);
    this.foodGeometry = new THREE.IcosahedronGeometry(0.24, 0);
    this.foodMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#7fd9c4',
      emissiveIntensity: 0.55,
      roughness: 0.6,
      flatShading: true,
    });
    this.foodMesh = new THREE.InstancedMesh(this.foodGeometry, this.foodMaterial, 96);
    this.foodMesh.frustumCulled = false;
    this.group.add(this.foodMesh);
    this.inkCloud = new THREE.Mesh(
      new THREE.SphereGeometry(1, 14, 10),
      new THREE.MeshBasicMaterial({ color: '#102331', transparent: true, opacity: 0, depthWrite: false, side: THREE.BackSide }),
    );
    this.inkCloud.visible = false;
    this.group.add(this.inkCloud);
    for (let i = 0; i < 96; i += 1) {
      this.foods.push({
        position: new THREE.Vector3(),
        type: 'plankton',
        nutrition: 8,
        active: false,
        timer: this.rng.range(0, 6),
        phase: this.rng.range(0, 6.28),
      });
    }
    void world;
  }

  private pickDef(world: OceanWorld, position: THREE.Vector3): CreatureDef {
    const zone = world.zoneAt(position.x, position.z, Math.max(0, -position.y));
    const pool = this.byZone[zone];
    const weighted: CreatureDef[] = [];
    for (const def of pool) {
      const weight = clamp(1 + def.popularity / 45, 1, 4);
      for (let i = 0; i < Math.floor(weight); i += 1) weighted.push(def);
    }
    return this.rng.pick(weighted.length > 0 ? weighted : pool.length > 0 ? pool : this.catalog);
  }

  private spawnAgent(world: OceanWorld, player: Player, minDistance = 55, maxDistance = 145): void {
    const angle = this.rng.range(0, Math.PI * 2);
    const distance = this.rng.range(minDistance, maxDistance);
    const x = player.position.x + Math.cos(angle) * distance;
    const z = player.position.z + Math.sin(angle) * distance;
    let def = this.pickDef(world, new THREE.Vector3(x, -30, z));
    const predators = this.agents.filter((agent) => agent.def.behavior.aggression > 0.65).length;
    if (def.behavior.aggression > 0.65 && predators > Math.max(2, this.agents.length * 0.28)) {
      def = this.pickDef(world, new THREE.Vector3(x, -30, z));
    }
    const floor = world.heightAt(x, z);
    const preferred = (def.depth[0] + Math.min(def.depth[1], 140)) * 0.45;
    const y = clamp(-preferred + this.rng.range(-8, 8), floor + 3, -1.5);
    const rig = buildCreature(def);
    const scale = clamp(def.size * 0.42 + 0.32, 0.35, 2.1);
    rig.setScale(scale);
    const position = new THREE.Vector3(x, y, z);
    const agent: Agent = {
      uid: `a${(this.agentSeq += 1)}`,
      def,
      rig,
      position,
      velocity: new THREE.Vector3(),
      heading: this.rng.range(0, Math.PI * 2),
      speed: 0,
      radius: agentRadius(def),
      health: def.stats.health * clamp(0.6 + def.size * 0.12, 0.7, 1.4),
      duelTimer: 0,
      duelCooldown: 0,
      duelTargetId: '',
      escapeBoost: 0,
      cachedPrey: null,
      cachedThreat: null,
      cachedSteer: new THREE.Vector3(),
      cachedSpeedScale: 0.5,
      steerReady: false,
      wander: new THREE.Vector3(x + this.rng.range(-30, 30), y + this.rng.range(-8, 8), z + this.rng.range(-30, 30)),
      wanderTimer: this.rng.range(1, 5),
      alert: 0,
      attackTimer: 0,
      seen: false,
      dead: false,
      ...createBrain(def, position),
    };
    this.group.add(rig.root);
    this.agents.push(agent);
  }

  private updateFood(dt: number, world: OceanWorld, player: Player, time: number): void {
    const lureRange = player.activeAbility === 'glow' ? lureRadius(player.def) : 0;
    this.lureTimer -= dt;
    if (lureRange > 0 && this.lureTimer <= 0) {
      this.lureTimer = lureInterval();
      const index = this.foods.findIndex((food) => !food.active);
      if (index >= 0) {
        const food = this.foods[index];
        food.active = true;
        food.type = 'prey';
        food.nutrition = 18;
        food.position.set(
          player.position.x + this.rng.range(-lureRange * 0.5, lureRange * 0.5),
          player.position.y + this.rng.range(-6, 6),
          player.position.z + this.rng.range(-lureRange * 0.5, lureRange * 0.5),
        );
      }
    }
    const types: FoodType[] = ['plankton', 'algae', 'detritus', 'prey', 'pearl'];
    for (let i = 0; i < this.foods.length; i += 1) {
      const food = this.foods[i];
      if (!food.active) {
        food.timer -= dt;
        if (food.timer <= 0) {
          food.active = true;
          food.type = this.rng.pick(types);
          food.nutrition = food.type === 'pearl' ? 34 : food.type === 'prey' ? 24 : food.type === 'algae' ? 15 : 10;
          food.position.set(
            player.position.x + this.rng.range(-85, 85),
            clamp(player.position.y + this.rng.range(-26, 16), world.heightAt(player.position.x, player.position.z) + 2, -1.5),
            player.position.z + this.rng.range(-85, 85),
          );
        }
      }
      const dx = food.position.x - player.position.x;
      const dz = food.position.z - player.position.z;
      if (dx > 100) food.position.x -= 200;
      if (dx < -100) food.position.x += 200;
      if (dz > 100) food.position.z -= 200;
      if (dz < -100) food.position.z += 200;
      const floor = world.heightAt(food.position.x, food.position.z);
      if (food.position.y < floor + 1) food.position.y = floor + 1;
      if (food.position.y > -1.2) food.position.y = -1.2;
      if (food.type === 'pearl') {
        const floor = world.heightAt(food.position.x, food.position.z);
        food.position.y = Math.max(food.position.y, floor + 1.2);
      }
      if (food.type === 'plankton') {
        const migration = lerp(-38, -6, world.night) + Math.sin(food.phase) * 4;
        food.position.y = damp(food.position.y, migration, 0.14, dt);
      }
      food.position.y += Math.sin(time * 0.8 + food.phase) * dt * 0.12;

      this.scratch.position.copy(food.position);
      this.scratch.rotation.set(time * 0.3 + food.phase, time * 0.2, 0);
      const scale = food.active ? (food.type === 'pearl' ? 1.15 : 0.6) + Math.sin(time * 1.6 + food.phase) * 0.12 : 0;
      this.scratch.scale.setScalar(scale);
      this.scratch.updateMatrix();
      this.foodMesh.setMatrixAt(i, this.scratch.matrix);
      this.foodMesh.setColorAt(i, this.foodColorScratch.set(FOOD_COLOR[food.type]));
    }
    this.foodMesh.instanceMatrix.needsUpdate = true;
    if (this.foodMesh.instanceColor) this.foodMesh.instanceColor.needsUpdate = true;
  }

  private compatible(diet: Diet, type: FoodType): boolean {
    if (type === 'pearl') return true;
    if (diet === 'omnivore') return true;
    if (diet === 'carnivore') return type === 'prey' || type === 'plankton';
    if (diet === 'herbivore') return type === 'algae';
    if (diet === 'filter' || diet === 'plankton') return type === 'plankton';
    return type === 'detritus';
  }

  private dropFood(position: THREE.Vector3, type: FoodType, nutrition: number): void {
    const index = this.foods.findIndex((food) => !food.active);
    if (index < 0) return;
    const food = this.foods[index];
    food.active = true;
    food.type = type;
    food.nutrition = nutrition;
    food.position.copy(position);
  }

  bloom(center: THREE.Vector3): void {
    let drops = 0;
    for (const food of this.foods) {
      if (food.active) continue;
      food.active = true;
      food.type = 'plankton';
      food.nutrition = 12;
      food.position.set(center.x + this.rng.range(-40, 40), clamp(center.y + this.rng.range(-18, 12), -60, -1.5), center.z + this.rng.range(-40, 40));
      drops += 1;
      if (drops >= 26) break;
    }
  }

  visit(center: THREE.Vector3, def: CreatureDef): void {
    if (this.agents.length >= 40) return;
    const rig = buildCreature(def);
    rig.setScale(clamp(def.size * 0.5 + 0.4, 0.5, 2.6));
    const position = center.clone().add(new THREE.Vector3(this.rng.range(-26, 26), this.rng.range(-12, 4), this.rng.range(-26, 26)));
    position.y = clamp(position.y, -70, -2);
    rig.root.position.copy(position);
    this.group.add(rig.root);
    this.agents.push({
      uid: `a${(this.agentSeq += 1)}`,
      def,
      rig,
      position,
      velocity: new THREE.Vector3(),
      heading: this.rng.range(0, Math.PI * 2),
      speed: 0,
      radius: agentRadius(def),
      health: def.stats.health,
      duelTimer: 0,
      duelCooldown: 0,
      duelTargetId: '',
      escapeBoost: 0,
      cachedPrey: null,
      cachedThreat: null,
      cachedSteer: new THREE.Vector3(),
      cachedSpeedScale: 0.5,
      steerReady: false,
      wander: position.clone(),
      wanderTimer: this.rng.range(1, 4),
      alert: 0,
      attackTimer: 0,
      seen: false,
      dead: false,
      ...createBrain(def, position),
    });
  }

  consumeNear(position: THREE.Vector3, radius: number, def: CreatureDef, speed: number): FoodTarget | null {
    const diet = def.diet;
    let nearest = -1;
    let best = radius * radius;
    for (let i = 0; i < this.foods.length; i += 1) {
      const food = this.foods[i];
      if (!food.active || !this.compatible(diet, food.type) && !(hasBio(def, 'filter_feeding') && food.type === 'plankton')) continue;
      const distSq = food.position.distanceToSquared(position);
      if (distSq < best) {
        best = distSq;
        nearest = i;
      }
    }
    if (nearest < 0) return null;
    const food = this.foods[nearest];
    food.active = false;
    food.timer = this.rng.range(4, 11);
    this.scratch.scale.setScalar(0);
    this.scratch.updateMatrix();
    this.foodMesh.setMatrixAt(nearest, this.scratch.matrix);
    this.foodMesh.instanceMatrix.needsUpdate = true;
    let bonus = 1;
    if (hasBio(def, 'electroreception') && food.type === 'prey') bonus *= 1 + electroPreyBonus(def);
    if (hasBio(def, 'filter_feeding') && speed > 2) bonus *= 1.2;
    if (def.traits.includes('ambush') && speed < 2) bonus *= 1.3;
    return { nutrition: Math.round(food.nutrition * bonus), name: food.type };
  }

  update(
    dt: number,
    time: number,
    world: OceanWorld,
    player: Player,
    onDiscover: (def: CreatureDef) => void,
    onDamage: (amount: number) => void,
    onDuel?: (message: string, kind: 'start' | 'hit' | 'win' | 'escape') => void,
    frustum?: THREE.Frustum,
  ): void {
    const safeDt = Math.min(dt, 0.05);
    this.frameCount += 1;
    this.playerDuelCooldown = Math.max(0, this.playerDuelCooldown - safeDt);
    // Seed an initial nearby population over the first frames: the steady-state
    // trickle spawns one agent per 0.6s at 55-145m, which leaves the ocean
    // visibly empty for the first minute (measured in QA: agents=0 at t+2s).
    if (this.initialSpawns < 12) {
      // One batch per update call, to spread the buildCreature cost.
      const batch = Math.min(4, 12 - this.initialSpawns);
      for (let i = 0; i < batch; i += 1) this.spawnAgent(world, player, 16, 65);
      this.initialSpawns += batch;
    }
    this.accumulator += safeDt;
    if (this.accumulator > 0.6 && this.agents.length < 30) {
      this.accumulator = 0;
      this.spawnAgent(world, player);
    }
    if (!this.foodsSeeded) {
      // Starter food (#2): on the first update only, activate up to 8 inactive
      // foods in a disc within 25 m of the player (radius <= 20 horizontal,
      // +-6 vertical, so the 3D distance stays under 25 m), y clamped above
      // the seabed at the food's own x/z. Types cycle through those the
      // player's diet accepts (compatible()), so every species gets food it
      // can actually eat; nutrition mirrors updateFood's natural spawns.
      this.foodsSeeded = true;
      const starterTypes = (['plankton', 'algae', 'prey', 'detritus'] as FoodType[])
        .filter((type) => this.compatible(player.def.diet, type));
      let seeded = 0;
      for (const food of this.foods) {
        if (seeded >= 8) break;
        if (food.active) continue;
        const angle = this.rng.range(0, Math.PI * 2);
        const radius = Math.sqrt(this.rng.next()) * 20;
        const x = player.position.x + Math.cos(angle) * radius;
        const z = player.position.z + Math.sin(angle) * radius;
        food.type = starterTypes.length > 0 ? starterTypes[seeded % starterTypes.length] : 'pearl';
        food.nutrition = food.type === 'pearl' ? 34 : food.type === 'prey' ? 24 : food.type === 'algae' ? 15 : 10;
        food.position.set(
          x,
          clamp(player.position.y + this.rng.range(-6, 6), world.heightAt(x, z) + 1, -1.5),
          z,
        );
        food.active = true;
        seeded += 1;
      }
    }
    this.updateFood(safeDt, world, player, time);

    const ability = player.activeAbility;
    if (ability === 'ink' && player.abilityDuration > 0) this.inkLife = player.abilityDuration;
    this.inkLife = Math.max(0, this.inkLife - safeDt);
    this.inkCloud.visible = this.inkLife > 0;
    if (this.inkCloud.visible) {
      this.inkCloud.position.copy(player.position);
      const grow = 2.5 + (1 - this.inkLife / 3.2) * 4;
      this.inkCloud.scale.setScalar(grow);
      (this.inkCloud.material as THREE.MeshBasicMaterial).opacity = Math.min(0.62, this.inkLife * 0.26);
    }

    // One spatial grid per update, shared by the decide, duel and overlap phases:
    // dt is capped at 0.05 above, so no agent moves a full 10-unit cell within one
    // update (duels do not move agents at all, and resolveOverlaps already worked
    // against its own start-of-phase grid). Agents removed mid-loop are flagged
    // dead so stale buckets still holding them are skipped by the dead checks.
    const frameGrid = this.spatialGrid();

    for (let i = this.agents.length - 1; i >= 0; i -= 1) {
      const agent = this.agents[i];
      if (agent.dead) {
        this.group.remove(agent.rig.root);
        agent.rig.dispose();
        this.agents.splice(i, 1);
        continue;
      }
      const distance = agent.position.distanceTo(player.position);
      if (distance > 230) {
        agent.dead = true;
        this.group.remove(agent.rig.root);
        agent.rig.dispose();
        this.agents.splice(i, 1);
        continue;
      }
      if (!agent.seen && distance < 34) {
        agent.seen = true;
        onDiscover(agent.def);
      }

      const hidden = ability === 'camouflage' || (ability === 'ink' && this.inkLife > 0 && distance < 22);
      const threatRange = detectionRange(player.def) * (player.currentSpeed > 6 ? 1.25 : 1);
      const playerThreat = !hidden && distance < threatRange && player.def.stats.health > agent.def.stats.health * 1.3 && player.def.behavior.aggression > 0.5;
      const isPredator = agent.def.behavior.aggression > 0.65;
      const steer = this.steerScratch.set(0, 0, 0);
      let speedScale = 0.5;
      if (agent.duelTimer > 0 || agent.escapeBoost > 0) speedScale *= 1.3;

      let prey = agent.cachedPrey && !agent.cachedPrey.dead ? agent.cachedPrey : null;
      let threatAgent = agent.cachedThreat && !agent.cachedThreat.dead ? agent.cachedThreat : null;
      let preyDistance = prey ? prey.position.distanceTo(agent.position) : Infinity;
      let threatDistance = threatAgent ? threatAgent.position.distanceTo(agent.position) : Infinity;
      // Far-agent half-rate steering (#3): agents >120 m from the player run
      // the decide/steer phase (wander repick, prey/threat rescan, flock scan,
      // current/diel adjustments) only on alternate frames, reusing the last
      // computed steer/speedScale on the skipped frames. The uid offset in
      // the parity staggers far agents across frames, and because the decide
      // cadence below is (frameCount + uid) % 4, every decide frame is also a
      // steering frame, so no rescan is ever missed (the cached speedScale
      // also freezes the duel/escape multiplier between steering frames —
      // far-field only). Agents within 120 m
      // (initial spawns, duel/bond partners near the player) always take the
      // runSteering path and are behaviour-identical. Integration below
      // (velocity damping, Yuka vehicle, position advance, rig transform)
      // still runs every frame with freshly recomputed prey/threat distances.
      const uidNumber = Number(agent.uid.slice(1));
      const runSteering = distance <= 120 || !agent.steerReady || (this.frameCount + uidNumber) % 2 === 0;
      if (runSteering) {
      agent.wanderTimer -= safeDt;
      if (agent.wanderTimer <= 0) {
        agent.wanderTimer = this.rng.range(2.5, 7);
        agent.wander.set(
          agent.position.x + this.rng.range(-30, 30),
          clamp(agent.position.y + this.rng.range(-12, 12), world.heightAt(agent.position.x, agent.position.z) + 3, -2),
          agent.position.z + this.rng.range(-30, 30),
        );
      }
      const decide = (this.frameCount + uidNumber) % 4 === 0;
      if (!hidden && decide) {
        prey = null;
        threatAgent = null;
        preyDistance = 34;
        threatDistance = 26;
        for (const other of this.nearbyAgents(agent, frameGrid)) {
          if (other === agent || other.dead) continue;
          const gap = other.position.distanceTo(agent.position);
          if (isPredator && other.def.size < agent.def.size * 0.72 && gap < (hasBio(agent.def, 'electroreception') ? 46 : preyDistance)) {
            prey = other;
            preyDistance = gap;
          }
          if (other.def.behavior.aggression > 0.65 && other.def.size > agent.def.size * 1.4 && gap < threatDistance) {
            threatAgent = other;
            threatDistance = gap;
          }
        }
        agent.cachedPrey = prey;
        agent.cachedThreat = threatAgent;
      }

      if (ability === 'none' && player.abilityDuration > 0 && distance < 46) {
        const curious = agent.def.behavior.curiosity > 0.5;
        steer.copy(player.position).sub(agent.position).normalize().multiplyScalar(curious ? 1 : -1);
        speedScale = curious ? 0.8 : 1.1;
        agent.alert = damp(agent.alert, 0.5, 4, safeDt);
      } else if (ability === 'shock' && player.abilityDuration > 0 && distance < shockRange(player.def)) {
        speedScale *= 0.2;
        agent.alert = damp(agent.alert, 1, 6, safeDt);
        steer.copy(player.position).sub(agent.position).normalize().multiplyScalar(-0.6);
      } else if (ability === 'glow' && player.abilityDuration > 0 && distance < 40 && agent.def.behavior.curiosity > 0.6) {
        steer.copy(player.position).sub(agent.position).normalize();
        speedScale = 0.9;
      } else if (threatAgent && threatDistance < 24) {
        steer.copy(agent.position).sub(threatAgent.position).normalize();
        speedScale = 1.35;
        agent.alert = damp(agent.alert, 1, 5, safeDt);
      } else if (prey && preyDistance < 32) {
        steer.copy(prey.position).sub(agent.position).normalize();
        speedScale = 1.15;
        agent.alert = damp(agent.alert, 0.8, 5, safeDt);
      } else if (isPredator && distance < 46 && !playerThreat && !hidden) {
        steer.copy(player.position).sub(agent.position).normalize();
        speedScale = 1.2;
        agent.alert = damp(agent.alert, 1, 4, safeDt);
      } else if (distance < 26 && playerThreat && !isPredator) {
        steer.copy(agent.position).sub(player.position).normalize();
        speedScale = 1.3;
        agent.alert = damp(agent.alert, 1, 5, safeDt);
      } else {
        agent.alert = damp(agent.alert, 0, 1.2, safeDt);
        steer.copy(agent.wander).sub(agent.position);
        if (steer.length() < 4) {
          agent.wander.copy(agent.position).add(this.wanderOffsetScratch.set(this.rng.range(-40, 40), this.rng.range(-10, 10), this.rng.range(-40, 40)));
        }
        steer.normalize();
        if (agent.def.behavior.social > 0.6) {
          let count = 0;
          const center = this.flockCenterScratch.set(0, 0, 0);
          const alignment = this.flockAlignmentScratch.set(0, 0, 0);
          for (const other of this.agents) {
            if (other === agent || other.def.id !== agent.def.id) continue;
            const d = other.position.distanceTo(agent.position);
            if (d > 26) continue;
            center.add(other.position);
            alignment.add(other.velocity);
            if (d < 5) steer.addScaledVector(this.separationScratch.copy(agent.position).sub(other.position).normalize(), 0.8);
            count += 1;
          }
          if (count > 0) {
            center.divideScalar(count).sub(agent.position).normalize();
            alignment.divideScalar(count);
            steer.addScaledVector(center, 0.7).addScaledVector(alignment, 0.12);
          }
        }
      }

      if (agent.def.traits.includes('benthic')) {
        const floor = world.heightAt(agent.position.x, agent.position.z);
        steer.y += clamp(floor + 5 - agent.position.y, -1, 1) * 0.5;
      }
      const diel = agent.def.behavior.diel;
      const deepBand = Math.min(agent.def.depth[1], 140);
      const migrationY = diel === 'nocturnal'
        ? lerp(-deepBand, -7, world.night)
        : diel === 'diurnal'
          ? lerp(-9, -deepBand, world.night)
          : lerp(-agent.def.depth[0] - 12, -deepBand * 0.6, 0.5);
      steer.y += clamp((migrationY - agent.position.y) / 22, -1, 1) * 0.55;

      const home = agent.def.zone;
      if (home === 'polar' && agent.position.z > -280) steer.z -= 0.45;
      if (home === 'deep' && agent.position.x < 240 && agent.position.y > -95) {
        steer.x += 0.35;
        steer.y -= 0.35;
      }
      if (home === 'reef' && (agent.position.x > 220 || agent.position.z < -260)) {
        steer.x += clamp(-agent.position.x / 300, -0.4, 0.4);
        steer.z += clamp(-agent.position.z / 300, -0.4, 0.4);
      }
      steer.y += (Math.sin(time * 0.4 + agent.heading) * 0.6 - agent.position.y * 0.004) * 0.3;
      steer.y = clamp(steer.y, -0.65, 0.65);
      steer.addScaledVector(world.currentAt(agent.position.x, agent.position.z, time, this.currentScratch), agent.def.movement === 'drifting' ? 1.4 : 0.35);
      steer.normalize();
      agent.cachedSteer.copy(steer);
      agent.cachedSpeedScale = speedScale;
      agent.steerReady = true;
      } else {
        steer.copy(agent.cachedSteer);
        speedScale = agent.cachedSpeedScale;
      }

      const cruise = (agent.def.speed * 6 + 1) * speedScale * (agent.def.movement === 'drifting' ? 0.45 : 1);
      agent.speed = damp(agent.speed, cruise, 1.6, safeDt);
      agent.velocity.x = damp(agent.velocity.x, steer.x * agent.speed, 2, safeDt);
      agent.velocity.y = damp(agent.velocity.y, steer.y * agent.speed * 0.7, 2, safeDt);
      agent.velocity.z = damp(agent.velocity.z, steer.z * agent.speed, 2, safeDt);

      const fleeing = Boolean(threatAgent && threatDistance < 24) || (distance < 26 && playerThreat && !isPredator);
      const targetPoint = fleeing
        ? (threatAgent && threatDistance < 24 ? threatAgent.position : player.position)
        : prey && preyDistance < 32
          ? prey.position
          : isPredator && distance < 46 && !playerThreat && !hidden ? player.position : agent.wander;
      agent.vehicle.position.set(agent.position.x, agent.position.y, agent.position.z);
      agent.vehicle.velocity.set(agent.velocity.x, agent.velocity.y, agent.velocity.z);
      agent.yukaTarget.set(targetPoint.x, targetPoint.y, targetPoint.z);
      agent.seek.target = agent.yukaTarget;
      agent.flee.target = agent.yukaTarget;
      agent.vehicle.steering.clear().add(fleeing ? agent.flee : agent.seek);
      agent.vehicle.update(safeDt);
      const guided = agent.vehicle.velocity;
      agent.velocity.x = lerp(agent.velocity.x, guided.x, 0.42);
      agent.velocity.y = lerp(agent.velocity.y, guided.y, 0.3);
      agent.velocity.z = lerp(agent.velocity.z, guided.z, 0.42);

      agent.position.addScaledVector(agent.velocity, safeDt);
      const floor = world.heightAt(agent.position.x, agent.position.z);
      if (agent.position.y < floor + 1.5) {
        agent.position.y = floor + 1.5;
        agent.velocity.y = Math.max(0, agent.velocity.y);
      }
      if (agent.position.y > -1.2) {
        agent.position.y = -1.2;
        agent.velocity.y = Math.min(0, agent.velocity.y);
      }
      if (agent.velocity.lengthSq() > 0.06) agent.heading = Math.atan2(-agent.velocity.z, agent.velocity.x);
      agent.rig.root.position.copy(agent.position);
      agent.rig.root.rotation.y = damp(agent.rig.root.rotation.y, agent.heading, 2.4, safeDt);
      if (hasBio(agent.def, 'cleaner_symbiosis') && distance < cleanerHealRange(agent.def)) {
        player.health = Math.min(player.maxHealth, player.health + safeDt * 2.5);
      }
      agent.rig.setGlow(agent.def.traits.includes('bioluminescent') ? world.night * 0.7 : 0);
      agent.rig.setAlert(agent.alert);
      if (!frustum || frustum.containsPoint(agent.position)) agent.rig.update(time, safeDt, clamp01(agent.speed / 9), agent.alert * 0.3);

      agent.attackTimer -= safeDt;
      if (electricAttackRange(agent.def) > 0 && distance < electricAttackRange(agent.def) && agent.attackTimer <= 0 && !playerThreat) {
        agent.attackTimer = 3.2;
        onDamage(3.5 + agent.def.size);
      }
      if (isPredator && distance < 4.5 && agent.attackTimer <= 0 && !playerThreat) {
        agent.attackTimer = hasBio(agent.def, 'electric_organ') ? 3.4 : 2.4;
        const bite = 5 + agent.def.size * 3;
        onDamage(bite * venomDamageMultiplier(agent.def) * (hasBio(agent.def, 'electric_organ') ? 0.5 : 1));
        if (hasBio(player.def, 'venom')) {
          agent.speed = 0;
          agent.alert = 0;
          agent.velocity.multiplyScalar(-0.4);
        }
      }
    }
    this.updateDuels(safeDt, frameGrid, onDuel);
    this.resolveOverlaps(player, frameGrid);
  }

  private spatialGrid(cell = 10): Map<string, Agent[]> {
    const grid = new Map<string, Agent[]>();
    for (const agent of this.agents) {
      if (agent.dead) continue;
      const key = `${Math.floor(agent.position.x / cell)},${Math.floor(agent.position.y / cell)},${Math.floor(agent.position.z / cell)}`;
      const bucket = grid.get(key);
      if (bucket) bucket.push(agent);
      else grid.set(key, [agent]);
    }
    return grid;
  }

  private nearbyAgents(agent: Agent, grid: Map<string, Agent[]>, cell = 10): Agent[] {
    const result: Agent[] = [];
    const cx = Math.floor(agent.position.x / cell);
    const cy = Math.floor(agent.position.y / cell);
    const cz = Math.floor(agent.position.z / cell);
    for (let x = -1; x <= 1; x += 1) {
      for (let y = -1; y <= 1; y += 1) {
        for (let z = -1; z <= 1; z += 1) {
          const bucket = grid.get(`${cx + x},${cy + y},${cz + z}`);
          if (bucket) result.push(...bucket);
        }
      }
    }
    return result;
  }

  private updateDuels(dt: number, grid: Map<string, Agent[]>, onDuel?: (message: string, kind: 'start' | 'hit' | 'win' | 'escape') => void): void {
    for (const agent of this.agents) {
      agent.duelTimer = Math.max(0, agent.duelTimer - dt);
      agent.duelCooldown = Math.max(0, agent.duelCooldown - dt);
      agent.escapeBoost = Math.max(0, agent.escapeBoost - dt);
      if (agent.dead || agent.duelTimer > 0 || agent.duelCooldown > 0 || agent.def.behavior.aggression <= 0.65) continue;
      let target: Agent | null = null;
      let best = Infinity;
      for (const other of this.nearbyAgents(agent, grid)) {
        if (other === agent || other.dead || other.duelTimer > 0 || other.duelCooldown > 0) continue;
        if (other.def.size >= agent.def.size * 0.9) continue;
        const gap = other.position.distanceTo(agent.position);
        if (gap > agent.radius + other.radius + 2.2 || gap >= best) continue;
        target = other;
        best = gap;
      }
      if (!target) continue;
      agent.duelTimer = 3.4;
      agent.duelTargetId = target.uid;
      target.duelTimer = 3.4;
      target.duelTargetId = agent.uid;
      target.escapeBoost = 3.4;
      onDuel?.(`Duel · ${agent.def.name} hunts ${target.def.name}`, 'start');
    }

    for (const agent of this.agents) {
      if (agent.dead || agent.duelTimer <= 0 || !agent.duelTargetId) continue;
      const target = this.agents.find((candidate) => candidate.uid === agent.duelTargetId);
      if (!target || target.dead) {
        agent.duelTimer = 0;
        continue;
      }
      const gap = agent.position.distanceTo(target.position);
      const hunter = agent.def.behavior.aggression > 0.65 && target.def.size < agent.def.size * 0.9;
      if (hunter && gap < agent.radius + target.radius + 2 && agent.attackTimer <= 0) {
        agent.attackTimer = 0.55;
        target.health -= (4 + agent.def.size * 2.5) * (hasBio(agent.def, 'venom') ? 1.4 : 1);
        target.escapeBoost = 3.4;
        onDuel?.(`${agent.def.name} strikes ${target.def.name}`, 'hit');
        if (target.health <= 0) {
          target.dead = true;
          this.dropFood(target.position, 'prey', 14 + Math.round(target.def.size * 4));
          agent.duelTimer = 0;
          agent.duelCooldown = 6;
          target.duelTimer = 0;
          onDuel?.(`${agent.def.name} caught ${target.def.name}`, 'win');
        }
      }
      if (gap > 18) {
        agent.duelTimer = 0;
        target.duelTimer = 0;
        agent.duelCooldown = 5;
        target.duelCooldown = 5;
        onDuel?.(`${target.def.name} escaped`, 'escape');
      }
    }
  }

  private resolveOverlaps(player: Player, grid: Map<string, Agent[]>): void {
    const playerRadius = agentRadius(player.def);
    for (const a of this.agents) {
      if (a.dead) continue;
      for (const b of this.nearbyAgents(a, grid)) {
        if (b === a || b.dead) continue;
        const delta = this.overlapDeltaScratch.copy(b.position).sub(a.position);
        const distance = delta.length();
        const minimum = a.radius + b.radius + 0.5;
        if (distance > 0.001 && distance < minimum) {
          delta.multiplyScalar((minimum - distance) * 0.5 / distance);
          a.position.sub(delta);
          b.position.add(delta);
        }
      }
      const away = this.overlapAwayScratch.copy(a.position).sub(player.position);
      const distance = away.length();
      const minimum = a.radius + playerRadius + 0.4;
      if (distance > 0.001 && distance < minimum) a.position.addScaledVector(away, (minimum - distance) / distance);
      a.position.y = clamp(a.position.y, -160, -1.5);
      a.rig.root.position.copy(a.position);
    }
  }

  forceDuel(): boolean {
    const eligible = (agent: Agent): boolean => !agent.dead && agent.duelTimer <= 0 && agent.duelCooldown <= 0;
    const predator = this.agents.find((agent) => eligible(agent) && agent.def.behavior.aggression > 0.65);
    const prey = this.agents.find((agent) => eligible(agent) && predator && agent !== predator && agent.def.size < predator.def.size * 0.9);
    if (!predator || !prey) return false;
    prey.position.copy(predator.position).add(new THREE.Vector3(2, 0, 0));
    prey.velocity.set(0, 0, 0);
    predator.duelTimer = 0;
    predator.duelCooldown = 0;
    predator.duelTargetId = '';
    prey.duelTimer = 0;
    prey.duelCooldown = 0;
    prey.duelTargetId = '';
    prey.escapeBoost = 0;
    return true;
  }

  playerDuel(player: Player): { kind: 'strike' | 'win' | 'escape'; message: string } | null {
    if (this.playerDuelCooldown > 0) return null;
    let prey: Agent | null = null;
    let best = Infinity;
    for (const agent of this.agents) {
      if (agent.dead) continue;
      const gap = agent.position.distanceTo(player.position);
      const reach = player.def.size * 0.8 + agent.radius + 3;
      if (gap > reach || gap >= best) continue;
      if (player.def.size < agent.def.size * 0.85 && !hasBio(player.def, 'venom') && !hasBio(player.def, 'electric_organ')) continue;
      prey = agent;
      best = gap;
    }
    if (prey) {
      this.playerDuelCooldown = 0.55;
      const damage = (5 + player.def.size * 3) * (hasBio(player.def, 'venom') ? 1.5 : 1) * (hasBio(player.def, 'electric_organ') ? 1.3 : 1);
      prey.health -= damage;
      prey.alert = 1;
      prey.escapeBoost = 3.4;
      if (prey.health <= 0) {
        prey.dead = true;
        this.dropFood(prey.position, 'prey', 14 + Math.round(prey.def.size * 4));
        this.playerDuelCooldown = 1.2;
        return { kind: 'win', message: `Duel won · ${player.def.name} caught ${prey.def.name}` };
      }
      return { kind: 'strike', message: `You strike ${prey.def.name} · it darts away` };
    }
    const predator = this.agents.find((agent) => !agent.dead && agent.def.behavior.aggression > 0.65
      && agent.def.size > player.def.size * 1.1 && agent.position.distanceTo(player.position) < 9);
    if (predator) {
      this.playerDuelCooldown = 4;
      player.escapeBurst();
      return { kind: 'escape', message: `You slip from ${predator.def.name}'s reach` };
    }
    return null;
  }

  bondNear(position: THREE.Vector3, def: CreatureDef, radius: number): boolean {
    const mate = this.agents.find((agent) => agent.def.id === def.id && agent.position.distanceTo(position) < radius);
    if (!mate || this.agents.length >= 38) return false;
    const offset = new THREE.Vector3(this.rng.range(-6, 6), this.rng.range(-2, 3), this.rng.range(-6, 6));
    const juvenilePosition = mate.position.clone().add(offset);
    juvenilePosition.y = clamp(juvenilePosition.y, -20, -1.5);
    this.makeJuvenile(def, juvenilePosition, clamp(def.size * 0.42 + 0.32, 0.35, 2.1) * 0.55);
    return true;
  }

  spawnCompanion(def: CreatureDef, position: THREE.Vector3): void {
    if (this.agents.length >= 40) return;
    this.makeJuvenile(def, position.clone(), clamp(def.size * 0.42 + 0.32, 0.35, 2.1) * 0.55);
  }

  private makeJuvenile(def: CreatureDef, position: THREE.Vector3, scaleFactor: number): void {
    const rig = buildCreature(def);
    rig.setScale(scaleFactor);
    this.group.add(rig.root);
    this.agents.push({
      uid: `a${(this.agentSeq += 1)}`,
      def,
      rig,
      position,
      velocity: new THREE.Vector3(),
      heading: this.rng.range(0, Math.PI * 2),
      speed: 0,
      radius: agentRadius(def) * 0.55,
      health: def.stats.health * 0.5,
      duelTimer: 0,
      duelCooldown: 0,
      duelTargetId: '',
      escapeBoost: 0,
      cachedPrey: null,
      cachedThreat: null,
      cachedSteer: new THREE.Vector3(),
      cachedSpeedScale: 0.5,
      steerReady: false,
      wander: position.clone(),
      wanderTimer: this.rng.range(1, 4),
      alert: 0,
      attackTimer: 0,
      seen: true,
      dead: false,
      ...createBrain(def, position),
    });
  }

  foodNear(position: THREE.Vector3, radius: number, def: CreatureDef): number | null {
    let best = radius;
    for (const food of this.foods) {
      if (!food.active || !this.compatible(def.diet, food.type)) continue;
      const distance = food.position.distanceTo(position);
      if (distance < best) best = distance;
    }
    return best < radius ? best : null;
  }

  agentCount(): number {
    return this.agents.length;
  }

  minGap(): number {
    if (this.agents.length < 2) return 0;
    let best = Infinity;
    for (let i = 0; i < this.agents.length; i += 1) {
      for (let j = i + 1; j < this.agents.length; j += 1) {
        const a = this.agents[i];
        const b = this.agents[j];
        best = Math.min(best, a.position.distanceTo(b.position) - a.radius - b.radius);
      }
    }
    return best;
  }

  duelCount(): number {
    return Math.ceil(this.agents.filter((agent) => agent.duelTimer > 0).length / 2);
  }

  nearby(position: THREE.Vector3, radius: number): Array<{ def: CreatureDef; distance: number; dx: number; dz: number }> {
    return this.agents
      .filter((agent) => agent.position.distanceTo(position) < radius)
      .map((agent) => ({
        def: agent.def,
        distance: agent.position.distanceTo(position),
        dx: agent.position.x - position.x,
        dz: agent.position.z - position.z,
      }))
      .sort((a, b) => a.distance - b.distance);
  }

  dispose(): void {
    for (const agent of this.agents) {
      this.group.remove(agent.rig.root);
      agent.rig.dispose();
    }
    this.agents.length = 0;
    this.inkCloud.geometry.dispose();
    (this.inkCloud.material as THREE.Material).dispose();
    this.foodMesh.dispose();
    this.foodGeometry.dispose();
    this.foodMaterial.dispose();
    this.group.clear();
  }
}
