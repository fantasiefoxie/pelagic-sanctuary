import * as THREE from 'three';
import { ParametricGeometry } from 'three/examples/jsm/geometries/ParametricGeometry.js';
import type { CreatureDef } from '../data/types';
import { hasBio } from './biology';
import { clamp, clamp01 } from '../util/math';
import pixelSprites from '../data/pixel-sprites.json';

export interface CreatureRig {
  root: THREE.Group;
  visual: THREE.Group;
  update(time: number, dt: number, speed: number, turn: number): void;
  setGlow(level: number): void;
  setTransparency(level: number): void;
  setAlert(level: number): void;
  setScale(scale: number): void;
  setSpriteMode(enabled: boolean): void;
  dispose(): void;
}

interface Parts {
  visual: THREE.Group;
  tail?: THREE.Object3D;
  fluke?: THREE.Object3D;
  fins: THREE.Object3D[];
  wings: THREE.Object3D[];
  segments: THREE.Object3D[];
  arms: THREE.Object3D[];
  tentacles: THREE.Object3D[];
  legs: THREE.Object3D[];
  glow: THREE.Mesh[];
  bodyMeshes: THREE.Mesh[];
  phase: number;
}

const UNIT_SPHERE = new THREE.SphereGeometry(1, 14, 10);
const UNIT_CONE = new THREE.ConeGeometry(1, 1, 5, 1);
const SHARED_GEOMETRIES = new Set<THREE.BufferGeometry>([UNIT_SPHERE, UNIT_CONE]);
const spriteMaterials = new Map<string, THREE.SpriteMaterial>();
const spriteRigs = new Set<{ rig: CreatureRig; sprite: THREE.Sprite }>();
let spriteMode = false;
const warnedSpriteBodies = new Set<string>();

function pixelSpriteUrl(body: string): string {
  const url = pixelSprites[body as keyof typeof pixelSprites];
  if (url) return url;
  if (!warnedSpriteBodies.has(body)) {
    warnedSpriteBodies.add(body);
    console.warn(`[pelagic] no pixel sprite for body "${body}"; falling back to the "fish" sprite`);
  }
  return pixelSprites.fish;
}

function spriteAspect(body: string): number {
  const url = pixelSpriteUrl(body);
  const base64 = url.split(',')[1];
  if (!base64) return 1.4;
  const bytes = atob(base64);
  const width = bytes.charCodeAt(16) * 0x1000000 + bytes.charCodeAt(17) * 0x10000 + bytes.charCodeAt(18) * 0x100 + bytes.charCodeAt(19);
  const height = bytes.charCodeAt(20) * 0x1000000 + bytes.charCodeAt(21) * 0x10000 + bytes.charCodeAt(22) * 0x100 + bytes.charCodeAt(23);
  return width > 0 && height > 0 ? width / height : 1.4;
}

function spriteMaterial(body: string): THREE.SpriteMaterial {
  const cached = spriteMaterials.get(body);
  if (cached) return cached;
  const url = pixelSpriteUrl(body);
  const texture = new THREE.TextureLoader().load(url, () => {
    const image = texture.image as { width?: number; height?: number } | undefined;
    if (image?.width && image.height) material.userData.aspect = image.width / image.height;
    material.needsUpdate = true;
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  // No mipmaps: alpha-averaged mips + alphaTest discarded thin features
  // (fins/tails) at range, making sprites look disjointed. NearestFilter
  // keeps every authored pixel (aliased, but whole).
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  // fog:false + toneMapped:false keep the authored pixel palette solid and
  // saturated at any distance (fog/ACES washed sprites toward the water).
  const material = new THREE.SpriteMaterial({ map: texture, transparent: false, alphaTest: 0.5, depthTest: true, depthWrite: true, fog: false, toneMapped: false });
  material.userData.aspect = spriteAspect(body);
  spriteMaterials.set(body, material);
  return material;
}

export function setCreatureSpriteMode(enabled: boolean): void {
  spriteMode = enabled;
  for (const entry of spriteRigs) entry.rig.setSpriteMode(enabled);
}

function ellipsoid(rx: number, ry: number, rz: number, material: THREE.Material, position: THREE.Vector3): THREE.Mesh {
  const mesh = new THREE.Mesh(UNIT_SPHERE, material);
  mesh.scale.set(rx, ry, rz);
  mesh.position.copy(position);
  return mesh;
}

function cone(radius: number, height: number, material: THREE.Material, position: THREE.Vector3, rotation = new THREE.Euler()): THREE.Mesh {
  const mesh = new THREE.Mesh(UNIT_CONE, material);
  mesh.scale.set(radius, height, radius);
  mesh.position.copy(position);
  mesh.rotation.copy(rotation);
  return mesh;
}

function blade(width: number, length: number, material: THREE.Material, position: THREE.Vector3, rotation = new THREE.Euler()): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(width * 0.55, length * 0.55, width * 0.12, length);
  shape.quadraticCurveTo(-width * 0.25, length * 0.5, 0, 0);
  const geometry = new THREE.ShapeGeometry(shape, 8);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(position);
  mesh.rotation.copy(rotation);
  return mesh;
}

function tube(points: THREE.Vector3[], radius: number, material: THREE.Material, tubular = 12): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, tubular, radius, 5, false), material);
}

function v(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, y, z);
}

type HullProfile = (u: number) => number;

function hull(length: number, height: number, width: number, profile: HullProfile, material: THREE.Material, position = v(0, 0, 0)): THREE.Mesh {
  const geometry = new ParametricGeometry((u, vv, target) => {
    const radius = Math.max(0.01, profile(u));
    const theta = vv * Math.PI * 2;
    target.set((u - 0.5) * length, Math.sin(theta) * height * radius, Math.cos(theta) * width * radius);
  }, 16, 10);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(position);
  return mesh;
}

const fishProfile: HullProfile = (u) => Math.sin(Math.PI * (0.06 + 0.88 * u)) * (0.28 + 0.72 * u);
const deepFishProfile: HullProfile = (u) => Math.sin(Math.PI * (0.04 + 0.92 * u)) * (0.3 + 0.7 * u);
const sharkProfile: HullProfile = (u) => Math.sin(Math.PI * (0.03 + 0.94 * u)) * (0.2 + 0.8 * u);
const whaleProfile: HullProfile = (u) => Math.sin(Math.PI * (0.03 + 0.94 * u)) * (0.82 - 0.42 * u);
const dolphinProfile: HullProfile = (u) => Math.sin(Math.PI * (0.04 + 0.93 * u)) * (0.34 + 0.66 * u);

function mark(material: THREE.Material, positions: THREE.Vector3[], radius: number, group: THREE.Group): void {
  for (const position of positions) group.add(ellipsoid(radius, radius, radius * 0.45, material, position));
}

function bodySurface(def: CreatureDef, x: number, yFraction: number, side: number): THREE.Vector3 {
  const name = def.name.toLowerCase();
  if (def.body === 'fish') {
    const deep = /clownfish|angelfish|butterflyfish|damselfish|discus|gourami|goldfish|puffer|triggerfish/.test(name);
    const long = /needlefish|gar|pipefish|sailfish|marlin|swordfish|barracuda/.test(name);
    return hullSurface(2.05, deep ? 0.66 : long ? 0.34 : 0.5, deep ? 0.2 : 0.34, deep ? deepFishProfile : long ? sharkProfile : fishProfile, x, side, yFraction);
  }
  if (def.body === 'shark') {
    const whaleShark = /whale shark/.test(name);
    return hullSurface(3.0, whaleShark ? 0.6 : 0.5, whaleShark ? 0.62 : 0.48, sharkProfile, x, side, yFraction);
  }
  if (def.body === 'whale') {
    const sperm = /sperm whale/.test(name);
    return hullSurface(sperm ? 3.8 : 4.4, sperm ? 0.85 : 0.78, sperm ? 0.86 : 0.8, whaleProfile, x, side, yFraction);
  }
  if (def.body === 'dolphin') {
    const orca = /orca|killer whale/.test(name);
    return hullSurface(3.1, orca ? 0.62 : 0.5, orca ? 0.56 : 0.44, dolphinProfile, x, side, yFraction);
  }
  const yf = clamp(yFraction, -0.95, 0.95);
  const zf = Math.sqrt(Math.max(0.01, 1 - yf * yf));
  return v(x, 0.42 * yf, 0.42 * zf * side);
}

function hullSurface(length: number, height: number, width: number, profile: HullProfile, x: number, side: number, yFraction = 0.2): THREE.Vector3 {
  const u = clamp01(x / length + 0.5);
  const radius = Math.max(0.01, profile(u));
  const yf = clamp(yFraction, -0.95, 0.95);
  const zf = Math.sqrt(Math.max(0.01, 1 - yf * yf));
  return v(x, height * radius * yf, width * radius * zf * side);
}

function bandOnHull(material: THREE.Material, length: number, height: number, width: number, profile: HullProfile, x: number, group: THREE.Group): void {
  const u = clamp01(x / length + 0.5);
  const radius = Math.max(0.01, profile(u));
  const points = [0, Math.PI / 2, Math.PI, Math.PI * 1.5, Math.PI * 2].map((angle) => v(
    x,
    height * radius * Math.sin(angle),
    width * radius * Math.cos(angle),
  ));
  group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 14, 0.026, 4, false), material));
}

export function buildCreature(def: CreatureDef): CreatureRig {
  const root = new THREE.Group();
  const visual = new THREE.Group();
  root.add(visual);
  const colors = def.colors;
  const translucent = def.traits.includes('translucent') || def.body === 'jelly';
  const roughness = def.traits.includes('armored') ? 0.56 : def.traits.includes('soft') || translucent ? 0.42 : 0.82;
  const metalness = def.traits.includes('armored') ? 0.14 : 0.04;
  const makeMaterial = (color: string, emissive = 0): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: true,
    emissive: new THREE.Color(color),
    emissiveIntensity: emissive,
    transparent: translucent,
    opacity: translucent ? 0.72 : 1,
    side: THREE.DoubleSide,
  });
  const bodyMat = makeMaterial(colors[0], def.traits.includes('bioluminescent') ? 0.25 : 0);
  const bellyMat = makeMaterial(colors[1]);
  const accentMat = makeMaterial(colors[2], def.traits.includes('bioluminescent') ? 0.35 : 0);
  // Fins/tails use a body-blended tone so appendages read as one creature
  // instead of contrasting detached parts.
  const finMat = makeMaterial(`#${new THREE.Color(colors[0]).lerp(new THREE.Color(colors[2]), 0.32).getHexString()}`);
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#f7f4e8', roughness: 0.4, emissive: '#33474b', emissiveIntensity: 0.18 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: '#15252c', roughness: 0.25 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: colors[2],
    emissive: new THREE.Color(colors[2]),
    emissiveIntensity: 0.6,
    transparent: true,
    opacity: 0.86,
    roughness: 0.4,
  });
  const materials: THREE.Material[] = [bodyMat, bellyMat, accentMat, finMat, eyeMat, pupilMat, glowMat];
  const parts: Parts = { visual, fins: [], wings: [], segments: [], arms: [], tentacles: [], legs: [], glow: [], bodyMeshes: [], phase: def.size * 0.7 };

  const eyes = (x: number, y: number, z: number, size: number): void => {
    for (const side of [-1, 1]) {
      const eye = ellipsoid(size, size, size * 0.55, eyeMat, v(x, y, z * side));
      const pupil = ellipsoid(size * 0.5, size * 0.55, size * 0.3, pupilMat, v(x + size * 0.55, y, z * side + side * size * 0.18));
      visual.add(eye, pupil);
    }
  };

  const glowDot = (position: THREE.Vector3, radius: number): void => {
    const mesh = ellipsoid(radius, radius, radius, glowMat, position);
    parts.glow.push(mesh);
    visual.add(mesh);
  };

  buildBody(def, visual, parts, { bodyMat, bellyMat, accentMat, finMat, eyeMat, pupilMat, glowMat }, eyes, glowDot);
  addBioAnatomy(visual, def, materials, parts, { bodyMat, bellyMat, accentMat }, glowDot, (x, yf, side) => bodySurface(def, x, yf, side));

  const glowBase = def.traits.includes('bioluminescent') ? 0.7 : 0.05;
  let glowLevel = glowBase;
  let alert = 0;
  let baseScale = 1;
  const baseOpacity = materials.map((material) => (material as THREE.MeshStandardMaterial).opacity);
  const transparentState = materials.map((material) => (material as THREE.MeshStandardMaterial).transparent);

  const spriteMat = spriteMaterial(def.body).clone();
  const sprite = new THREE.Sprite(spriteMat);
  const span = clamp(0.9 + def.size * 0.45, 1.1, 3.6);
  // def.size spans 0.05..27 in the catalog, but callers clamp the root scale
  // (player/ecosystem) and the procedural geometry is unit-sized, so locomotion
  // tempo uses a clamped log factor instead of the raw size.
  const freqScale = clamp(1.28 - Math.log10(1 + Math.max(0, def.size)) * 0.38, 0.72, 1.3);
  let spriteAlpha = 1;
  let spriteGlow = 0;
  let spriteAlert = 0;
  let spriteTransparent = false;
  let cachedSpriteAspect = Number.NaN;
  const applySpriteScale = (): void => {
    const aspect = Number(spriteMat.userData.aspect) || 1.4;
    if (aspect === cachedSpriteAspect) return;
    cachedSpriteAspect = aspect;
    sprite.scale.set(span, span / aspect, 1);
  };
  const applySpriteState = (): void => {
    const transparent = spriteAlpha < 0.99;
    spriteMat.opacity = spriteAlpha;
    if (transparent !== spriteTransparent) {
      spriteTransparent = transparent;
      spriteMat.transparent = transparent;
      spriteMat.depthWrite = !transparent;
      spriteMat.alphaTest = transparent ? 0.02 : 0.5;
      spriteMat.needsUpdate = true;
    }
    // Keep the multiplier near 1: values up to 1.28 washed sprites pale
    // (they read as translucent against the water).
    const brightness = 1 + spriteGlow * 0.08 + spriteAlert * 0.03;
    spriteMat.color.setRGB(brightness, brightness - spriteAlert * 0.02, brightness - spriteAlert * 0.05);
  };
  applySpriteScale();
  applySpriteState();
  sprite.visible = spriteMode;
  visual.visible = !spriteMode;
  root.add(sprite);

  const rig: CreatureRig = {
    root,
    visual,
    setGlow(level: number): void {
      glowLevel = glowBase + clamp01(level) * 1.6;
      spriteGlow = clamp01(level);
      applySpriteState();
      for (let index = 0; index < parts.glow.length; index += 1) {
        const material = parts.glow[index].material as THREE.MeshStandardMaterial;
        material.emissiveIntensity = glowLevel;
      }
      bodyMat.emissiveIntensity = (def.traits.includes('bioluminescent') ? 0.2 : 0) + glowLevel * 0.16;
      accentMat.emissiveIntensity = (def.traits.includes('bioluminescent') ? 0.3 : 0) + glowLevel * 0.2;
    },
    setTransparency(level: number): void {
      const fade = 1 - clamp01(level) * 0.62;
      spriteAlpha = fade;
      applySpriteState();
      for (let index = 0; index < materials.length; index += 1) {
        const standard = materials[index] as THREE.MeshStandardMaterial;
        const opacity = (baseOpacity[index] ?? 1) * fade;
        const transparent = opacity < 0.99;
        standard.opacity = opacity;
        standard.depthWrite = opacity > 0.9;
        if (transparent !== transparentState[index]) {
          transparentState[index] = transparent;
          standard.transparent = transparent;
          standard.needsUpdate = true;
        }
      }
    },
    setAlert(level: number): void {
      alert = clamp01(level);
      spriteAlert = alert;
      applySpriteState();
    },
    setScale(scale: number): void {
      baseScale = clamp(scale, 0.05, 6);
      root.scale.setScalar(baseScale);
    },
    update(time: number, dt: number, speed: number, turn: number): void {
      const motion = Number.isFinite(speed) ? clamp01(speed) : 0;
      const bank = Number.isFinite(turn) ? clamp(turn, -1, 1) : 0;
      const boost = clamp01((motion - 0.72) / 0.28);
      const t = (Number.isFinite(time) ? time : 0) + parts.phase;
      const wag = def.body === 'whale' || def.body === 'dolphin' || def.body === 'seal' || def.body === 'penguin';
      const axis: 'x' | 'y' = wag ? 'x' : 'y';
      const effort = (0.45 + motion * 0.75) * freqScale;
      let pulseX = 1;
      let pulseY = 1;
      let pulseZ = 1;

      switch (def.movement) {
        case 'thunniform': {
          if (parts.tail) parts.tail.rotation[axis] = Math.sin(t * 7.5 * effort) * (0.22 + motion * 0.24 + boost * 0.16) + Math.sin(t * 15 * effort - 0.9) * 0.045 * boost;
          for (let index = 0; index < parts.fins.length; index += 1) parts.fins[index].rotation.z = Math.sin(t * 2.4 + index) * 0.06;
          visual.rotation.z = Math.sin(t * 7.5 * effort - 0.7) * (0.035 * motion + boost * 0.02);
          break;
        }
        case 'undulate': {
          if (parts.tail) parts.tail.rotation[axis] = Math.sin(t * 6.4 * effort) * (0.3 + motion * 0.32 + boost * 0.12);
          for (let index = 0; index < parts.segments.length; index += 1) {
            parts.segments[index].rotation[axis] = Math.sin(t * 6.4 * effort - index * 0.55) * (0.06 + motion * 0.1 + boost * 0.04);
          }
          visual.rotation.y = Math.sin(t * 3.1) * 0.025 * (0.3 + motion);
          break;
        }
        case 'anguilliform': {
          for (let index = 0; index < parts.segments.length; index += 1) {
            const segment = parts.segments[index];
            const wave = Math.sin(t * 5.1 * effort - index * 0.78);
            segment.rotation.y = wave * (0.14 + motion * 0.2 + boost * 0.05);
            segment.position.z = wave * (0.03 + index * 0.006);
          }
          if (parts.tail) parts.tail.rotation.y = Math.sin(t * 5.1 * effort - parts.segments.length * 0.78) * (0.34 + motion * 0.12 + boost * 0.08);
          break;
        }
        case 'pulsing': {
          const bell = 1 + Math.sin(t * 2.9 * effort) * (0.11 + motion * 0.09 + boost * 0.05);
          pulseX = 1 / Math.sqrt(bell);
          pulseY = bell;
          pulseZ = 1 / Math.sqrt(bell);
          for (let index = 0; index < parts.tentacles.length; index += 1) {
            const tentacle = parts.tentacles[index];
            tentacle.rotation.x = Math.sin(t * 2.9 * effort - 0.6 + index * 0.12) * 0.2;
            tentacle.rotation.z = Math.cos(t * 2.0 + index * 0.4) * 0.14;
          }
          break;
        }
        case 'jet': {
          const pulse = 1 + Math.sin(t * 3.8 * effort) * 0.13;
          if (parts.tail) parts.tail.scale.set(pulse, 1 / Math.sqrt(pulse), 1 / Math.sqrt(pulse));
          for (let index = 0; index < parts.arms.length; index += 1) {
            const arm = parts.arms[index];
            arm.rotation.y = Math.sin(t * 3.4 + index * 0.7) * (0.16 + motion * 0.2 + boost * 0.06);
            arm.rotation.z = Math.cos(t * 2.6 + index * 0.5) * 0.12;
          }
          for (let index = 0; index < parts.tentacles.length; index += 1) {
            parts.tentacles[index].rotation.y = Math.sin(t * 2.4 + index) * 0.24;
          }
          break;
        }
        case 'gliding': {
          for (let index = 0; index < parts.wings.length; index += 1) {
            const wing = parts.wings[index];
            const side = index === 0 ? 1 : -1;
            wing.rotation.x = Math.sin(t * 1.9 * effort + index * Math.PI) * (0.2 + motion * 0.18 + boost * 0.08) * side;
          }
          if (parts.tail) parts.tail.rotation.y = Math.sin(t * 1.3) * 0.14;
          visual.position.y = Math.sin(t * 1.9) * 0.09;
          break;
        }
        case 'paddling': {
          if (parts.tail) parts.tail.rotation.x = Math.sin(t * 3.2 * effort) * (0.24 + motion * 0.18 + boost * 0.1);
          for (let index = 0; index < parts.fins.length; index += 1) {
            const fin = parts.fins[index];
            if (def.body === 'turtle') {
              fin.rotation.y = Math.sin(t * 3.0 * effort + index * 1.6) * (0.3 + motion * 0.36 + boost * 0.08);
              fin.rotation.z = Math.cos(t * 3.0 * effort + index * 1.6) * 0.18;
            } else {
              fin.rotation.x = Math.sin(t * 3.0 * effort + (index % 2) * Math.PI) * (0.16 + motion * 0.24 + boost * 0.06);
            }
          }
          break;
        }
        case 'walking': {
          for (let index = 0; index < parts.legs.length; index += 1) {
            parts.legs[index].rotation.y = Math.sin(t * 6 * effort + index * 1.1) * (0.12 + motion * 0.34 + boost * 0.08);
          }
          visual.position.y = Math.abs(Math.sin(t * 6 * effort)) * 0.06 * motion;
          break;
        }
        case 'crawling': {
          for (let index = 0; index < parts.segments.length; index += 1) {
            parts.segments[index].position.y = Math.sin(t * 2.6 + index * 0.6) * 0.045;
          }
          visual.rotation.z = Math.sin(t * 1.4) * 0.04;
          break;
        }
        default: {
          visual.position.y = Math.sin(t * 1.3) * 0.12;
          visual.rotation.z = Math.sin(t * 0.8) * 0.09;
          for (let index = 0; index < parts.tentacles.length; index += 1) {
            parts.tentacles[index].rotation.z = Math.sin(t * 1.7 + index * 0.5) * 0.16;
          }
          break;
        }
      }

      visual.rotation.x += (alert * 0.08 - visual.rotation.x) * Math.min(1, (dt || 0.016) * 4);
      // Bank/yaw into turns for every movement (previously only the default case used turn).
      visual.rotation.z += bank * 0.18;
      visual.rotation.y += bank * 0.1;
      // Boost surge along the body axis; identical to before below motion 0.72.
      visual.scale.set(pulseX * (1 + boost * 0.05), pulseY * (1 - boost * 0.02), pulseZ * (1 - boost * 0.02));
      if (spriteMode) {
        // Animate the billboard itself: bob + screen-plane waggle (SpriteMaterial
        // rotation) + squash-and-stretch on the swim beat. Without this the
        // sprite was a static plate while the hidden rig animated invisibly.
        const aspect = cachedSpriteAspect || 1.4;
        const beat = Math.sin(t * 7 * effort);
        sprite.position.y = Math.sin(t * 7 * effort - 0.7) * 0.05 * (0.35 + motion);
        spriteMat.rotation = beat * 0.07 * (0.3 + motion + boost * 0.5);
        sprite.scale.set(span * pulseX * (1 + beat * 0.03), (span / aspect) * pulseY * (1 - beat * 0.02), 1);
      }
      applySpriteScale();
    },
    setSpriteMode(enabled: boolean): void {
      sprite.visible = enabled;
      visual.visible = !enabled;
    },
    dispose(): void {
      root.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!(object instanceof THREE.Sprite) && mesh.geometry && !SHARED_GEOMETRIES.has(mesh.geometry)) mesh.geometry.dispose();
      });
        for (const material of materials) material.dispose();
        spriteMat.dispose();
        spriteRigs.delete(entry);
        root.clear();
      },
    };
  const entry = { rig, sprite };
  spriteRigs.add(entry);
  return rig;
}

export interface RigAuditIssue {
  id: string;
  name: string;
  body: string;
  detached: string[];
}

/**
 * Connectivity audit: every mesh in the visual rig must intersect (within a
 * small tolerance) the largest connected component (the body). Parts that
 * float free of the body — detached fins, eyes, glow dots — are reported.
 * Used by the audit hook to verify all 199 creatures stay whole.
 */
export function auditCreatureRig(def: CreatureDef): RigAuditIssue | null {
  const rig = buildCreature(def);
  try {
    rig.root.updateMatrixWorld(true);
    const meshes: Array<{ box: THREE.Box3; label: string }> = [];
    rig.visual.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        const box = new THREE.Box3().setFromObject(object, true);
        if (!box.isEmpty()) {
          const center = box.getCenter(new THREE.Vector3());
          meshes.push({ box, label: `${object.geometry.type}@(${center.x.toFixed(2)},${center.y.toFixed(2)},${center.z.toFixed(2)})` });
        }
      }
    });
    if (meshes.length < 2) return null;
    const parent = meshes.map((_, index) => index);
    const find = (a: number): number => (parent[a] === a ? a : (parent[a] = find(parent[a])));
    const expanded = meshes.map((mesh) => mesh.box.clone().expandByScalar(0.05));
    for (let i = 0; i < meshes.length; i += 1) {
      for (let j = i + 1; j < meshes.length; j += 1) {
        if (expanded[i].intersectsBox(expanded[j])) parent[find(i)] = find(j);
      }
    }
    const groups = new Map<number, number[]>();
    meshes.forEach((_, index) => {
      const rootIndex = find(index);
      groups.set(rootIndex, [...(groups.get(rootIndex) ?? []), index]);
    });
    let mainRoot = -1;
    let mainVolume = -1;
    for (const [rootIndex, members] of groups) {
      const volume = members.reduce((sum, index) => {
        const size = new THREE.Vector3();
        meshes[index].box.getSize(size);
        return sum + size.x * size.y * size.z;
      }, 0);
      if (volume > mainVolume) {
        mainVolume = volume;
        mainRoot = rootIndex;
      }
    }
    const detached: string[] = [];
    for (const [rootIndex, members] of groups) {
      if (rootIndex !== mainRoot) for (const index of members) detached.push(meshes[index].label);
    }
    return detached.length > 0 ? { id: def.id, name: def.name, body: def.body, detached } : null;
  } finally {
    rig.dispose();
  }
}

function addBioAnatomy(
  visual: THREE.Group,
  def: CreatureDef,
  materials: THREE.Material[],
  parts: Parts,
  palette: { bodyMat: THREE.Material; bellyMat: THREE.Material; accentMat: THREE.Material },
  glowDot: (position: THREE.Vector3, radius: number) => void,
  surface: (x: number, yFraction: number, side: number) => THREE.Vector3,
): void {
  const dark = new THREE.MeshStandardMaterial({ color: '#22323a', roughness: 0.85, flatShading: true });
  const pale = new THREE.MeshStandardMaterial({ color: '#dbe9e4', roughness: 0.7, flatShading: true });
  materials.push(dark, pale);
  // surface() is exact only for hull bodies; tube/segment bodies (eel,
  // seahorse, worm...) have no matching hull surface, so surface-based
  // decorations would float free of them (rig-audit verified).
  const hullBody = def.body === 'fish' || def.body === 'shark' || def.body === 'whale' || def.body === 'dolphin';

  if (hullBody && hasBio(def, 'electroreception')) {
    for (let i = 0; i < 6; i += 1) {
      const side = i % 2 === 0 ? 1 : -1;
      const porePos = surface(0.72 - i * 0.045, 0.02 + (i % 3) * 0.09, side);
      porePos.z *= 1.05;
      visual.add(ellipsoid(0.035, 0.035, 0.02, dark, porePos));
    }
  }
  if (hullBody && hasBio(def, 'lateral_line')) {
    for (const side of [-1, 1]) {
      // Densely sampled along the hull so the line hugs the surface instead
      // of cutting chords that sink in and poke out between sparse points.
      const line: THREE.Vector3[] = [];
      for (let i = 0; i <= 6; i += 1) {
        const point = surface(-0.9 + i * 0.26, 0.1, side);
        point.z *= 1.04;
        line.push(point);
      }
      visual.add(tube(line, 0.014, dark, 16));
    }
  }
  if (hullBody && hasBio(def, 'chromatophores')) {
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      const side = Math.cos(angle) >= 0 ? 1 : -1;
      const cell = ellipsoid(0.07, 0.07, 0.03, i % 3 === 0 ? palette.accentMat : palette.bodyMat,
        surface(Math.cos(angle) * 0.55 - 0.1, Math.sin(angle) * 0.8, side));
      visual.add(cell);
    }
  }
  if (hullBody && hasBio(def, 'venom')) {
    for (let i = 0; i < 5; i += 1) {
      const spineBase = surface(-0.5 + i * 0.24, 0.92, 1);
      visual.add(cone(0.05, 0.28, dark, spineBase, new THREE.Euler(0, 0, -0.2)));
    }
  }
  if (hasBio(def, 'lure')) {
    visual.add(tube([v(0.35, 0.35, 0), v(0.75, 0.75, 0), v(1.05, 0.95, 0)], 0.025, dark, 10));
    glowDot(v(1.08, 0.98, 0), 0.16);
  }
  if (hasBio(def, 'bioluminescence')) {
    if (hullBody) {
      for (let i = 0; i < 7; i += 1) {
        glowDot(surface(-0.7 + i * 0.22, -0.35, i % 2 === 0 ? 1 : -1), 0.045);
      }
    } else if (parts.segments.length > 0) {
      for (let i = 0; i < parts.segments.length; i += 2) {
        const seg = parts.segments[i].position;
        glowDot(v(seg.x, seg.y - 0.05, seg.z + 0.1), 0.045);
      }
    }
  }
  if (hullBody && hasBio(def, 'electric_organ')) {
    for (const side of [-1, 1]) {
      const organPos = surface(-0.35, -0.06, side);
      organPos.z *= 1.04;
      visual.add(ellipsoid(0.38, 0.22, 0.08, dark, organPos));
    }
  }
  if (hullBody && hasBio(def, 'salt_glands')) {
    for (const side of [-1, 1]) {
      const gland = surface(0.62, 0.14, side);
      gland.z *= 1.05;
      visual.add(ellipsoid(0.05, 0.06, 0.04, pale, gland));
    }
  }
  if (hasBio(def, 'male_pregnancy')) {
    visual.add(ellipsoid(0.28, 0.2, 0.2, palette.bellyMat, v(-0.15, -0.34, 0)));
  }
  if (hasBio(def, 'filter_feeding') && (def.body === 'whale' || def.body === 'shark')) {
    for (let i = 0; i < 8; i += 1) {
      visual.add(cone(0.02, 0.22, pale, v(1.15, -0.1 - i * 0.015, -0.12 + i * 0.035), new THREE.Euler(0, 0, Math.PI)));
    }
  }
  if (hasBio(def, 'echolocation')) {
    visual.add(ellipsoid(0.24, 0.2, 0.22, pale, v(0.76, 0.22, 0)));
  }
  if (hasBio(def, 'ink')) {
    visual.add(ellipsoid(0.14, 0.11, 0.12, dark, v(-0.72, -0.12, 0)));
  }
  if (hullBody && hasBio(def, 'ram_ventilation')) {
    // Gill slits as flush marks half-embedded in the hull surface. Tube
    // versions either sank mid-slit (straight chord) or poked out past the
    // silhouette as detached sticks ("gills out"); a squashed ellipsoid
    // centred ON the surface reads as a slit from every angle.
    for (let i = 0; i < 5; i += 1) {
      for (const side of [-1, 1]) {
        const pos = surface(0.47 - i * 0.13, -0.07, side);
        const slit = ellipsoid(0.028, 0.13, 0.02, dark, pos);
        slit.rotation.z = 0.25;
        visual.add(slit);
      }
    }
  }
  void parts;
}

interface Palette {
  bodyMat: THREE.MeshStandardMaterial;
  bellyMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  finMat: THREE.MeshStandardMaterial;
  eyeMat: THREE.Material;
  pupilMat: THREE.Material;
  glowMat: THREE.Material;
}

type EyeFn = (x: number, y: number, z: number, size: number) => void;
type GlowFn = (position: THREE.Vector3, radius: number) => void;

function buildBody(
  def: CreatureDef,
  visual: THREE.Group,
  parts: Parts,
  palette: Palette,
  eyes: EyeFn,
  glowDot: GlowFn,
): void {
  const { bodyMat, bellyMat, accentMat, finMat, eyeMat, glowMat } = palette;
  const y = v(0, 0, 0);
  // Solid ellipsoid fin: thick enough to read as one piece with the body
  // from every angle (flat blade shapes looked detached edge-on).
  const finMesh = (rx: number, ry: number, rz: number, position: THREE.Vector3, rotation?: THREE.Euler): THREE.Mesh => {
    const mesh = ellipsoid(rx, ry, rz, finMat, position);
    if (rotation) mesh.rotation.copy(rotation);
    return mesh;
  };
  const name = def.name.toLowerCase();
  const body = def.body;

  switch (body) {
    case 'fish': {
      const deep = /clownfish|angelfish|butterflyfish|damselfish|discus|gourami|goldfish|puffer|triggerfish/.test(name);
      const long = /needlefish|gar|pipefish|sailfish|marlin|swordfish|barracuda/.test(name);
      const spiny = /lionfish|scorpionfish|stonefish/.test(name);
      const glowing = /lanternfish|hatchetfish|dragonfish|flashlight/.test(name);
      const height = deep ? 0.66 : long ? 0.34 : 0.5;
      const width = deep ? 0.2 : 0.34;
      const profile = deep ? deepFishProfile : long ? sharkProfile : fishProfile;
      const bodyMesh = hull(2.05, height, width, profile, bodyMat);
      visual.add(bodyMesh);
      parts.bodyMeshes.push(bodyMesh);
      visual.add(hull(1.9, height * 0.42, width * 0.92, (u) => profile(u) * 0.8, bellyMat, v(0.04, -height * 0.12, 0)));
      const tail = new THREE.Group();
      tail.position.set(-0.86, 0, 0);
      tail.add(finMesh(long ? 0.36 : 0.42, long ? 0.22 : 0.24, 0.05, v(-0.3, 0.17, 0), new THREE.Euler(0, 0, -0.55)));
      tail.add(finMesh(long ? 0.36 : 0.42, long ? 0.22 : 0.24, 0.05, v(-0.3, -0.17, 0), new THREE.Euler(0, 0, 0.55)));
      visual.add(tail);
      parts.tail = tail;
      visual.add(finMesh(spiny ? 0.5 : 0.42, spiny ? 0.34 : 0.28, 0.045, v(-0.12, height * 0.62, 0), new THREE.Euler(0, 0, -0.25)));
      const finA = finMesh(0.34, 0.15, 0.04, v(0.08, -height * 0.3, width * 0.5), new THREE.Euler(0.3, -0.4, 0.35));
      const finB = finMesh(0.34, 0.15, 0.04, v(0.08, -height * 0.3, -width * 0.5), new THREE.Euler(-0.3, 0.4, 0.35));
      visual.add(finA, finB);
      parts.fins.push(finA, finB);
      if (deep && /clownfish|angelfish|butterflyfish|damselfish/.test(name)) {
        for (const x of [-0.5, 0.05, 0.58]) bandOnHull(bellyMat, 2.05, height, width, profile, x, visual);
      }
      if (spiny) {
        for (let i = 0; i < 7; i += 1) {
          visual.add(cone(0.035, 0.28, accentMat, v(-0.68 + i * 0.18, height * 0.92 + 0.08, 0), new THREE.Euler(0, 0, -0.2)));
        }
      }
      if (glowing) {
        for (let i = 0; i < 9; i += 1) glowDot(v(-0.7 + i * 0.17, -height * 0.42, width * 0.7), 0.035);
      }
      const eye = hullSurface(2.05, height, width, profile, 0.72, 1, 0.24);
      eyes(eye.x, eye.y, eye.z, deep ? 0.15 : 0.12);
      break;
    }
    case 'shark': {
      const hammer = /hammerhead|shovelhead|bonnethead/.test(name);
      const saw = /sawfish|saw shark/.test(name);
      const whaleShark = /whale shark/.test(name);
      const tiger = /tiger shark/.test(name);
      const thresher = /thresher/.test(name);
      const bodyHeight = whaleShark ? 0.6 : 0.5;
      const bodyWidth = whaleShark ? 0.62 : 0.48;
      const bodyMesh = hull(3.0, bodyHeight, bodyWidth, sharkProfile, bodyMat);
      visual.add(bodyMesh);
      parts.bodyMeshes.push(bodyMesh);
      visual.add(hull(2.8, 0.3, bodyWidth * 0.92, (u) => sharkProfile(u) * 0.6, bellyMat, v(0.05, -0.18, 0)));
      visual.add(cone(0.34, whaleShark ? 0.5 : 0.9, bodyMat, v(1.72, 0.03, 0), new THREE.Euler(0, 0, -Math.PI / 2)));
      const tail = new THREE.Group();
      tail.position.set(-1.28, 0, 0);
      tail.add(finMesh(thresher ? 0.95 : 0.52, thresher ? 0.3 : 0.32, 0.05, v(-0.34, 0.22, 0), new THREE.Euler(0, 0, -0.5)));
      tail.add(finMesh(0.38, 0.24, 0.045, v(-0.26, -0.18, 0), new THREE.Euler(0, 0, 0.5)));
      visual.add(tail);
      parts.tail = tail;
      visual.add(finMesh(0.5, 0.42, 0.05, v(-0.1, 0.3, 0), new THREE.Euler(0, 0, -0.2)));
      for (const side of [-1, 1]) {
        const fin = finMesh(0.55, 0.18, 0.045, v(0.18, -0.26, side * 0.2), new THREE.Euler(side * 0.55, side * -0.35, 0.3));
        visual.add(fin);
        parts.fins.push(fin);
      }
      for (let g = 0; g < 5; g += 1) {
        for (const side of [-1, 1]) {
          visual.add(tube([v(0.62 - g * 0.14, 0.12, side * 0.46), v(0.6 - g * 0.14, -0.24, side * 0.44)], 0.012, bellyMat, 3));
        }
      }
      if (hammer) {
        visual.add(ellipsoid(0.18, 0.16, 0.86, bodyMat, v(1.58, 0.08, 0)));
        for (const side of [-1, 1]) visual.add(ellipsoid(0.12, 0.12, 0.12, eyeMat, v(1.66, 0.12, side * 0.82)));
        eyes(1.66, 0.12, 0.82, 0.09);
      } else {
        const eye = hullSurface(3.0, bodyHeight, bodyWidth, sharkProfile, 1.32, 1, 0.22);
        eyes(eye.x, eye.y, eye.z, 0.1);
      }
      if (saw) {
        visual.add(tube([v(1.78, 0, 0), v(2.35, 0.02, 0), v(2.9, 0.04, 0)], 0.055, bellyMat, 8));
        for (let i = 0; i < 8; i += 1) {
          for (const side of [-1, 1]) visual.add(cone(0.018, 0.12, bellyMat, v(1.9 + i * 0.12, 0, side * 0.08), new THREE.Euler(side * Math.PI / 2, 0, 0)));
        }
      }
      if (whaleShark) {
        const spots: Array<[number, number, number]> = [
          [0.9, 0.3, 1], [0.4, 0.42, -1], [-0.2, 0.35, 1], [-0.7, 0.24, -1], [0.2, 0.22, 1], [-0.4, 0.18, -1],
        ];
        mark(bellyMat, spots.map(([x, yf, side]) => hullSurface(3.0, bodyHeight, bodyWidth, sharkProfile, x, side, yf)), 0.055, visual);
      }
      if (tiger) {
        for (const x of [0.7, 0.2, -0.3, -0.8]) bandOnHull(accentMat, 3.0, bodyHeight, bodyWidth, sharkProfile, x, visual);
      }
      break;
    }
    case 'ray': {
      const manta = /manta|devil ray/.test(name);
      const electric = /electric ray|torpedo|numbfish/.test(name);
      const central = ellipsoid(manta ? 0.7 : 0.85, 0.14, electric ? 0.8 : 0.66, bodyMat, y);
      visual.add(central);
      parts.bodyMeshes.push(central);
      visual.add(ellipsoid(0.58, 0.05, electric ? 0.74 : 0.56, bellyMat, v(0.08, -0.13, 0)));
      visual.add(cone(0.22, manta ? 0.4 : 0.62, bodyMat, v(0.92, 0, 0), new THREE.Euler(0, 0, -Math.PI / 2)));
      for (const side of [-1, 1]) {
        const wing = finMesh(0.55, 0.05, manta ? 1.0 : 0.8, v(-0.12, 0, side * 0.55), new THREE.Euler(side * 0.25, 0, 0.08));
        visual.add(wing);
        parts.wings.push(wing);
      }
      const tail = new THREE.Group();
      tail.position.set(-0.72, 0, 0);
      const tailLength = manta ? 0.8 : electric ? 0.5 : 1.8;
      tail.add(tube([v(0, 0, 0), v(-tailLength * 0.45, 0.04, 0), v(-tailLength, 0.1, 0)], manta ? 0.025 : 0.045, accentMat, 8));
      if (!manta && !electric) tail.add(cone(0.08, 0.34, bellyMat, v(-tailLength - 0.05, 0.12, 0), new THREE.Euler(0, 0, Math.PI / 2)));
      visual.add(tail);
      parts.tail = tail;
      if (manta) {
        for (const side of [-1, 1]) {
          visual.add(tube([v(0.82, 0.02, side * 0.28), v(1.08, -0.06, side * 0.34)], 0.07, bodyMat, 6));
        }
      }
      if (electric) {
        for (const side of [-1, 1]) mark(accentMat, [v(0.1, 0.08, side * 0.5), v(-0.25, 0.08, side * 0.42)], 0.07, visual);
      }
      eyes(0.58, 0.12, manta ? 0.42 : 0.3, 0.09);
      break;
    }
    case 'eel': {
      for (let i = 0; i < 10; i += 1) {
        const segment = new THREE.Group();
        segment.position.set(1.2 - i * 0.27, Math.sin(i * 0.25) * 0.05, 0);
        const radius = 0.22 - i * 0.013;
        segment.add(ellipsoid(0.18, radius, radius * 0.85, i < 3 ? bodyMat : (i % 2 === 0 ? bodyMat : accentMat), v(0, 0, 0)));
        visual.add(segment);
        parts.segments.push(segment);
      }
      const head = parts.segments[0];
      eyes(0.12, 0.08, 0.2, 0.07);
      visual.add(finMesh(0.2, 0.28, 0.04, v(1.3, 0.14, 0), new THREE.Euler(0, 0, -0.2)));
      head.rotation.z = 0.02;
      break;
    }
    case 'jelly': {
      const box = /box jelly|irukandji/.test(name);
      const dome = box
        ? new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.78, 0.72, 4), bodyMat)
        : new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), bodyMat);
      dome.scale.y = box ? 1 : 0.72;
      if (box) dome.rotation.y = Math.PI / 4;
      visual.add(dome);
      parts.bodyMeshes.push(dome);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.83, 0.055, 5, 24), accentMat);
      rim.rotation.x = Math.PI / 2;
      visual.add(rim);
      for (let i = 0; i < 12; i += 1) {
        const angle = (i / 12) * Math.PI * 2;
        const tentacle = new THREE.Group();
        tentacle.position.set(Math.cos(angle) * 0.68, -0.05, Math.sin(angle) * 0.68);
        tentacle.add(tube([v(0, 0, 0), v(0.04, -0.7, 0), v(-0.04, -1.5, 0)], 0.022, i % 3 === 0 ? accentMat : bodyMat, 7));
        visual.add(tentacle);
        parts.tentacles.push(tentacle);
      }
      for (let i = 0; i < 4; i += 1) {
        const angle = (i / 4) * Math.PI * 2;
        const arm = tube([v(0, -0.05, 0), v(Math.cos(angle) * 0.2, -0.5, Math.sin(angle) * 0.2), v(Math.cos(angle) * 0.1, -1.0, Math.sin(angle) * 0.1)], 0.07, bellyMat, 8);
        visual.add(arm);
      }
      glowDot(v(0, 0.45, 0), 0.12);
      break;
    }
    case 'squid': {
      const mantle = new THREE.Group();
      mantle.add(cone(0.4, 1.5, bodyMat, v(-0.55, 0, 0), new THREE.Euler(0, 0, Math.PI / 2)));
      mantle.add(ellipsoid(0.4, 0.38, 0.38, bodyMat, v(0.1, 0, 0)));
      for (const side of [-1, 1]) mantle.add(finMesh(0.3, 0.36, 0.05, v(-0.42, 0, side * 0.3), new THREE.Euler(side * 1.2, 0, 0)));
      visual.add(mantle);
      parts.tail = mantle;
      for (let i = 0; i < 8; i += 1) {
        const angle = (i / 8) * Math.PI * 2;
        const arm = new THREE.Group();
        arm.position.set(0.42, 0, 0);
        arm.add(tube([v(0, 0, 0), v(0.35, Math.sin(angle) * 0.14, Math.cos(angle) * 0.14), v(0.75, Math.sin(angle) * 0.26, Math.cos(angle) * 0.26)], 0.045, bodyMat, 8));
        visual.add(arm);
        parts.arms.push(arm);
      }
      for (const side of [-1, 1]) {
        const tentacle = new THREE.Group();
        tentacle.position.set(0.42, 0, side * 0.18);
        tentacle.add(tube([v(0, 0, 0), v(0.6, 0, side * 0.15), v(1.15, 0.02, side * 0.28)], 0.035, accentMat, 9));
        visual.add(tentacle);
        parts.tentacles.push(tentacle);
      }
      eyes(0.28, 0.2, 0.3, 0.13);
      glowDot(v(-0.3, -0.2, 0), 0.06);
      break;
    }
    case 'octopus': {
      const head = ellipsoid(0.55, 0.62, 0.55, bodyMat, v(-0.15, 0.18, 0));
      visual.add(head);
      parts.bodyMeshes.push(head);
      visual.add(ellipsoid(0.35, 0.32, 0.4, bellyMat, v(0.28, -0.1, 0)));
      for (let i = 0; i < 8; i += 1) {
        const angle = (i / 8) * Math.PI * 2;
        const arm = new THREE.Group();
        arm.position.set(0.22, -0.2, 0);
        const points = [v(0, 0, 0), v(0.45, -0.15, Math.sin(angle) * 0.28), v(0.85, -0.35, Math.sin(angle) * 0.5), v(1.15, -0.55, Math.cos(angle) * 0.45)];
        arm.add(tube(points, 0.085, i % 2 === 0 ? bodyMat : accentMat, 11));
        for (let s = 1; s < points.length; s += 1) {
          arm.add(ellipsoid(0.035, 0.014, 0.035, bellyMat, v(points[s].x, points[s].y - 0.07, points[s].z)));
        }
        visual.add(arm);
        parts.arms.push(arm);
      }
      mark(accentMat, [v(-0.28, 0.62, 0.16), v(-0.05, 0.74, -0.2), v(0.12, 0.55, 0.3), v(-0.35, 0.38, -0.24)], 0.045, visual);
      eyes(0.36, 0.24, 0.42, 0.14);
      break;
    }
    case 'crab': {
      const shell = ellipsoid(0.62, 0.28, 0.7, bodyMat, v(0, 0, 0));
      shell.scale.set(0.62, 0.26, 0.7);
      visual.add(shell);
      parts.bodyMeshes.push(shell);
      visual.add(ellipsoid(0.45, 0.1, 0.5, bellyMat, v(0, -0.22, 0)));
      for (const side of [-1, 1]) {
        const clawArm = new THREE.Group();
        clawArm.position.set(0.4, 0, side * 0.5);
        clawArm.add(tube([v(0, 0, 0), v(0.35, 0.05, side * 0.1)], 0.07, bodyMat, 5));
        clawArm.add(ellipsoid(0.2, 0.16, 0.13, accentMat, v(0.5, 0.05, side * 0.1)));
        clawArm.add(cone(0.11, 0.34, accentMat, v(0.66, 0.09, side * 0.08), new THREE.Euler(0, 0, -Math.PI / 2)));
        visual.add(clawArm);
        parts.arms.push(clawArm);
        for (let l = 0; l < 3; l += 1) {
          const leg = new THREE.Group();
          leg.position.set(-0.2 + l * 0.22, -0.05, side * 0.48);
          leg.add(tube([v(0, 0, 0), v(-0.1, -0.25, side * 0.32), v(-0.2, -0.5, side * 0.55)], 0.045, bodyMat, 6));
          visual.add(leg);
          parts.legs.push(leg);
        }
      }
      eyes(0.42, 0.32, 0.2, 0.08);
      break;
    }
    case 'shrimp': {
      for (let i = 0; i < 7; i += 1) {
        const segment = new THREE.Group();
        segment.position.set(0.7 - i * 0.22, -Math.sin(i * 0.3) * 0.08, 0);
        segment.add(ellipsoid(0.15, 0.18 - i * 0.012, 0.15 - i * 0.01, i % 2 === 0 ? bodyMat : accentMat, y));
        visual.add(segment);
        parts.segments.push(segment);
      }
      visual.add(cone(0.22, 0.4, accentMat, v(-0.95, -0.1, 0), new THREE.Euler(0, 0, Math.PI / 2)));
      for (const side of [-1, 1]) {
        visual.add(tube([v(0.8, 0.1, side * 0.08), v(1.3, 0.2, side * 0.2), v(1.8, 0.16, side * 0.35)], 0.017, accentMat, 8));
      }
      eyes(0.82, 0.14, 0.13, 0.08);
      break;
    }
    case 'whale': {
      const humpback = /humpback/.test(name);
      const blue = /blue whale/.test(name);
      const sperm = /sperm whale/.test(name);
      const right = /right whale|bowhead/.test(name);
      const gray = /gray whale|grey whale/.test(name);
      const bodyLength = sperm ? 3.8 : 4.4;
      const bodyHeight = sperm ? 0.85 : 0.78;
      const bodyWidth = sperm ? 0.86 : 0.8;
      const main = hull(bodyLength, bodyHeight, bodyWidth, whaleProfile, bodyMat);
      visual.add(main);
      parts.bodyMeshes.push(main);
      visual.add(hull(4.0, 0.42, 0.78, (u) => whaleProfile(u) * 0.62, bellyMat, v(0.05, -0.46, 0)));
      if (sperm) visual.add(ellipsoid(0.82, 0.68, 0.78, bodyMat, v(1.9, 0.22, 0)));
      const tail = new THREE.Group();
      tail.position.set(-2.15, 0, 0);
      tail.add(ellipsoid(0.42, 0.15, 0.32, bodyMat, y));
      for (const side of [-1, 1]) tail.add(blade(0.42, gray ? 0.85 : 0.95, accentMat, v(-0.18, 0, side * 0.2), new THREE.Euler(side * 1.36, 0, 0)));
      visual.add(tail);
      parts.tail = tail;
      for (const side of [-1, 1]) {
        const fin = finMesh(humpback ? 0.85 : 0.5, 0.16, 0.05, v(0.16, -0.4, side * 0.38), new THREE.Euler(side * 0.4, side * 1.35, 0.15));
        visual.add(fin);
        parts.fins.push(fin);
      }
      if (!right && !sperm && !gray) {
        const dorsal = hullSurface(bodyLength, bodyHeight, bodyWidth, whaleProfile, -0.85, 1, 0.95);
        visual.add(blade(0.28, 0.5, accentMat, v(dorsal.x, dorsal.y, 0), new THREE.Euler(0, 0, -0.45)));
      }
      if (humpback || blue) {
        for (let i = 0; i < 7; i += 1) {
          visual.add(tube([v(1.35 - i * 0.18, -0.58, -0.34), v(1.15 - i * 0.18, -0.78, 0), v(1.35 - i * 0.18, -0.58, 0.34)], 0.012, bellyMat, 8));
        }
      }
      if (right) {
        const callosities: Array<[number, number, number]> = [[1.65, 0.28, 1], [1.35, 0.38, -1], [1.05, 0.32, 1]];
        mark(bellyMat, callosities.map(([x, yf, side]) => hullSurface(bodyLength, bodyHeight, bodyWidth, whaleProfile, x, side, yf)), 0.1, visual);
      }
      visual.add(cone(0.2, 0.42, accentMat, v(2.1, -0.08, 0), new THREE.Euler(0, 0, -Math.PI / 2)));
      if (sperm) eyes(1.9, 0.26, 0.62, 0.09);
      else {
        const eye = hullSurface(bodyLength, bodyHeight, bodyWidth, whaleProfile, 1.72, 1, 0.24);
        eyes(eye.x, eye.y, eye.z, 0.09);
      }
      break;
    }
    case 'dolphin': {
      const orca = /orca|killer whale/.test(name);
      const narwhal = /narwhal/.test(name);
      const beluga = /beluga/.test(name);
      const bodyHeight = orca ? 0.62 : 0.5;
      const bodyWidth = orca ? 0.56 : 0.44;
      const main = hull(3.1, bodyHeight, bodyWidth, dolphinProfile, bodyMat);
      visual.add(main);
      parts.bodyMeshes.push(main);
      visual.add(hull(2.9, 0.26, orca ? 0.52 : 0.4, (u) => dolphinProfile(u) * 0.62, bellyMat, v(0.04, -0.28, 0)));
      visual.add(cone(beluga ? 0.2 : 0.14, beluga ? 0.34 : 0.68, bellyMat, v(1.62, -0.05, 0), new THREE.Euler(0, 0, -Math.PI / 2)));
      const tail = new THREE.Group();
      tail.position.set(-1.5, 0, 0);
      for (const side of [-1, 1]) tail.add(blade(0.3, 0.68, accentMat, v(0, 0, side * 0.14), new THREE.Euler(side * 1.4, 0, 0)));
      visual.add(tail);
      parts.tail = tail;
      if (!beluga && !narwhal) {
        const dorsal = hullSurface(3.1, bodyHeight, bodyWidth, dolphinProfile, -0.1, 1, 0.95);
        visual.add(blade(orca ? 0.42 : 0.3, orca ? 0.95 : 0.72, accentMat, v(dorsal.x, dorsal.y, 0), new THREE.Euler(0, 0, -0.35)));
      }
      for (const side of [-1, 1]) {
        const fin = finMesh(orca ? 0.48 : 0.34, 0.13, 0.04, v(0.1, -0.22, side * (orca ? 0.24 : 0.17)), new THREE.Euler(side * 0.55, side * -0.9, 0.3));
        visual.add(fin);
        parts.fins.push(fin);
      }
      if (orca) {
        for (const side of [-1, 1]) {
          const upper = hullSurface(3.1, bodyHeight, bodyWidth, dolphinProfile, 0.95, side, 0.18);
          const lower = hullSurface(3.1, bodyHeight, bodyWidth, dolphinProfile, 0.7, side, -0.45);
          mark(bellyMat, [upper, lower], 0.12, visual);
        }
      }
      if (narwhal) {
        visual.add(tube([v(1.8, 0, 0), v(2.55, 0.06, 0)], 0.045, bellyMat, 6));
        visual.add(cone(0.04, 0.35, bellyMat, v(2.72, 0.08, 0), new THREE.Euler(0, 0, -Math.PI / 2)));
      }
      const eye = hullSurface(3.1, bodyHeight, bodyWidth, dolphinProfile, 1.05, 1, 0.22);
      eyes(eye.x, eye.y, eye.z, 0.1);
      break;
    }
    case 'seal': {
      visual.add(ellipsoid(1.1, 0.42, 0.45, bodyMat, v(-0.25, 0, 0)));
      visual.add(ellipsoid(0.42, 0.38, 0.38, bodyMat, v(0.92, 0.1, 0)));
      visual.add(ellipsoid(0.25, 0.22, 0.3, bellyMat, v(1.25, -0.05, 0)));
      for (const side of [-1, 1]) {
        visual.add(ellipsoid(0.28, 0.32, 0.2, bellyMat, v(0.82, 0.05, side * 0.34)));
        const flipper = finMesh(0.3, 0.11, 0.04, v(-0.1, -0.16, side * 0.3), new THREE.Euler(side * 0.5, side * -0.5, 0.3));
        visual.add(flipper);
        parts.fins.push(flipper);
      }
      const tail = new THREE.Group();
      tail.position.set(-1.2, 0, 0);
      for (const side of [-1, 1]) tail.add(blade(0.28, 0.5, accentMat, v(0, 0, side * 0.14), new THREE.Euler(side * 1.4, 0, 0)));
      visual.add(tail);
      parts.tail = tail;
      eyes(1.05, 0.2, 0.3, 0.1);
      break;
    }
    case 'turtle': {
      const shell = ellipsoid(0.95, 0.34, 0.75, accentMat, v(0, 0.05, 0));
      visual.add(shell);
      parts.bodyMeshes.push(shell);
      visual.add(ellipsoid(0.78, 0.22, 0.6, bodyMat, v(0, -0.2, 0)));
      const leatherback = /leatherback/.test(name);
      for (let i = 0; i < 7; i += 1) {
        const angle = (i / 7) * Math.PI * 2;
        const plate = new THREE.Mesh(new THREE.CircleGeometry(leatherback ? 0.12 : 0.22, 6), leatherback ? accentMat : bodyMat);
        plate.position.set(Math.cos(angle) * 0.5, 0.31 + Math.cos(angle) * -0.04, Math.sin(angle) * 0.38);
        plate.rotation.x = -Math.PI / 2;
        visual.add(plate);
      }
      if (leatherback) {
        for (let i = 0; i < 5; i += 1) {
          visual.add(ellipsoid(0.13, 0.18, 0.12, bodyMat, v(-0.6 + i * 0.3, 0.39 - Math.abs(i - 2) * 0.03, 0)));
        }
      }
      visual.add(ellipsoid(0.28, 0.25, 0.26, bodyMat, v(1.0, 0.14, 0)));
      visual.add(cone(0.12, 0.3, bellyMat, v(1.26, 0.02, 0), new THREE.Euler(0, 0, -Math.PI / 2)));
      for (const px of [0.5, -0.55]) {
        for (const side of [-1, 1]) {
          const flipper = finMesh(0.4, 0.07, 0.17, v(px, -0.08, side * 0.5), new THREE.Euler(side * 0.9, 0, 0));
          visual.add(flipper);
          parts.fins.push(flipper);
        }
      }
      eyes(1.08, 0.22, 0.2, 0.08);
      break;
    }
    case 'seahorse': {
      const curve = new THREE.CatmullRomCurve3([
        v(0.1, 0.75, 0), v(-0.2, 0.4, 0), v(0.05, -0.1, 0), v(-0.15, -0.55, 0), v(-0.45, -0.7, 0), v(-0.6, -0.45, 0),
      ]);
      const bodyMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.17, 8, false), bodyMat);
      visual.add(bodyMesh);
      parts.bodyMeshes.push(bodyMesh);
      visual.add(ellipsoid(0.3, 0.3, 0.25, bodyMat, v(0.2, 0.9, 0)));
      visual.add(tube([v(0.35, 0.86, 0), v(0.7, 0.8, 0)], 0.09, bellyMat, 5));
      const fin = finMesh(0.16, 0.24, 0.04, v(-0.2, 0.2, 0.15), new THREE.Euler(0, 0, 0.5));
      visual.add(fin);
      parts.fins.push(fin);
      for (const side of [-1, 1]) {
        const eye = ellipsoid(0.07, 0.07, 0.04, palette.eyeMat, v(0.3, 0.98, side * 0.2));
        visual.add(eye);
      }
      glowDot(v(0.05, 0.3, 0), 0.05);
      break;
    }
    case 'starfish': {
      const center = ellipsoid(0.42, 0.18, 0.42, bodyMat, y);
      visual.add(center);
      parts.bodyMeshes.push(center);
      for (let i = 0; i < 5; i += 1) {
        const angle = (i / 5) * Math.PI * 2;
        const arm = new THREE.Group();
        arm.rotation.y = -angle;
        arm.add(cone(0.22, 0.95, i % 2 === 0 ? bodyMat : accentMat, v(0.55, 0, 0), new THREE.Euler(0, 0, -Math.PI / 2)));
        visual.add(arm);
        parts.segments.push(arm);
      }
      for (let i = 0; i < 7; i += 1) glowDot(v(Math.cos(i * 2.4) * 0.3, 0.18, Math.sin(i * 2.4) * 0.3), 0.035);
      break;
    }
    case 'urchin': {
      const core = ellipsoid(0.55, 0.55, 0.55, accentMat, y);
      visual.add(core);
      parts.bodyMeshes.push(core);
      for (let i = 0; i < 42; i += 1) {
        const phi = Math.acos(1 - (i / 42) * 2);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i;
        const dir = v(Math.cos(theta) * Math.sin(phi), Math.cos(phi), Math.sin(theta) * Math.sin(phi));
        const spine = cone(0.025, 0.75, bodyMat, dir.clone().multiplyScalar(0.85), new THREE.Euler());
        spine.quaternion.setFromUnitVectors(v(0, 1, 0), dir);
        visual.add(spine);
      }
      break;
    }
    case 'clam': {
      const lower = new THREE.Mesh(new THREE.SphereGeometry(0.8, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), bodyMat);
      const upper = new THREE.Mesh(new THREE.SphereGeometry(0.8, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), accentMat);
      lower.scale.set(1, 0.5, 0.9);
      upper.scale.set(1, 0.5, 0.9);
      upper.position.y = 0.08;
      visual.add(lower, upper);
      parts.bodyMeshes.push(lower, upper);
      parts.tail = upper;
      glowDot(v(0, 0.05, 0), 0.18);
      break;
    }
    case 'anemone': {
      visual.add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.6, 0.35, 9), bodyMat));
      for (let i = 0; i < 16; i += 1) {
        const angle = (i / 16) * Math.PI * 2;
        const radius = 0.2 + (i % 3) * 0.12;
        const tentacle = new THREE.Group();
        tentacle.position.set(Math.cos(angle) * radius, 0.15, Math.sin(angle) * radius);
        tentacle.add(tube([v(0, 0, 0), v(Math.cos(angle) * 0.1, 0.35, Math.sin(angle) * 0.1), v(Math.cos(angle) * 0.18, 0.7, Math.sin(angle) * 0.18)], 0.04, i % 2 === 0 ? accentMat : bellyMat, 6));
        visual.add(tentacle);
        parts.tentacles.push(tentacle);
      }
      glowDot(v(0, 0.1, 0), 0.1);
      break;
    }
    case 'worm': {
      const tubeWorm = /tube worm|tubeworm|giant tube/.test(name);
      if (tubeWorm) {
        visual.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.5, 9), bodyMat));
        for (let i = 0; i < 14; i += 1) {
          const angle = (i / 14) * Math.PI * 2;
          visual.add(tube([v(0, 0.72, 0), v(Math.cos(angle) * 0.18, 1.0, Math.sin(angle) * 0.18), v(Math.cos(angle) * 0.3, 1.32, Math.sin(angle) * 0.3)], 0.025, accentMat, 6));
        }
        glowDot(v(0, 1.05, 0), 0.08);
        break;
      }
      for (let i = 0; i < 9; i += 1) {
        const segment = new THREE.Group();
        segment.position.set(0.9 - i * 0.24, Math.sin(i * 0.3) * 0.05, 0);
        segment.add(ellipsoid(0.16, 0.17 - i * 0.008, 0.17, i % 2 === 0 ? bodyMat : accentMat, y));
        visual.add(segment);
        parts.segments.push(segment);
      }
      for (const side of [-1, 1]) visual.add(tube([v(1.05, 0.1, side * 0.06), v(1.4, 0.25, side * 0.15)], 0.014, accentMat, 5));
      break;
    }
    case 'isopod': {
      for (let i = 0; i < 7; i += 1) {
        const plate = new THREE.Group();
        plate.position.set(0.8 - i * 0.26, 0, 0);
        const shell = ellipsoid(0.18, 0.2 - i * 0.01, 0.26, i % 2 === 0 ? bodyMat : accentMat, y);
        plate.add(shell);
        for (const side of [-1, 1]) {
          const leg = tube([v(0, -0.1, side * 0.2), v(0, -0.3, side * 0.4)], 0.025, accentMat, 4);
          plate.add(leg);
          parts.legs.push(leg);
        }
        visual.add(plate);
        parts.segments.push(plate);
      }
      visual.add(ellipsoid(0.24, 0.2, 0.26, bodyMat, v(1.05, 0, 0)));
      for (const side of [-1, 1]) visual.add(tube([v(1.15, 0.1, side * 0.1), v(1.6, 0.18, side * 0.22)], 0.016, accentMat, 5));
      break;
    }
    case 'penguin': {
      const bodyMesh = ellipsoid(0.5, 0.75, 0.4, bodyMat, y);
      visual.add(bodyMesh);
      parts.bodyMeshes.push(bodyMesh);
      visual.add(ellipsoid(0.42, 0.6, 0.36, bellyMat, v(0.2, -0.05, 0)));
      visual.add(ellipsoid(0.32, 0.3, 0.3, bodyMat, v(0.02, 0.65, 0)));
      visual.add(cone(0.12, 0.42, accentMat, v(0.35, 0.62, 0), new THREE.Euler(0, 0, -Math.PI / 2)));
      for (const side of [-1, 1]) {
        const flipper = finMesh(0.16, 0.42, 0.05, v(-0.05, -0.02, side * 0.34), new THREE.Euler(side * 0.35, 0, 0.25));
        visual.add(flipper);
        parts.fins.push(flipper);
        visual.add(ellipsoid(0.18, 0.08, 0.14, accentMat, v(0.18, -0.72, side * 0.2)));
      }
      eyes(0.25, 0.72, 0.24, 0.07);
      break;
    }
    default: {
      visual.add(ellipsoid(0.9, 0.5, 0.35, bodyMat, y));
      eyes(0.6, 0.15, 0.28, 0.12);
      break;
    }
  }
  void glowMat;
}
