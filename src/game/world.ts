import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createNoise2D } from 'simplex-noise';
import { InstancedMesh2 } from '@three.ez/instanced-mesh';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';
import CustomShaderMaterial from 'three-custom-shader-material/vanilla';
import { Rng, hashString } from '../core/rng';
import { debugFlags } from '../core/debug';
import type { Zone } from '../data/types';
import { clamp, clamp01, damp, hexToRgb, lerp, smooth } from '../util/math';

const CHUNK_SIZE = 150;
const CHUNK_SEGMENTS = 26;
const CHUNK_RADIUS = 2;

interface Chunk {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  swayMaterials: THREE.MeshStandardMaterial[];
  terrain: THREE.Mesh;
}

const geometryProto = THREE.BufferGeometry.prototype as unknown as {
  computeBoundsTree: typeof computeBoundsTree;
  disposeBoundsTree: typeof disposeBoundsTree;
};
geometryProto.computeBoundsTree = computeBoundsTree;
geometryProto.disposeBoundsTree = disposeBoundsTree;
const meshProto = THREE.Mesh.prototype as unknown as { raycast: typeof acceleratedRaycast };
meshProto.raycast = acceleratedRaycast;

interface AnimatedLandmark {
  object: THREE.Object3D;
  baseY: number;
  phase: number;
  kind: 'bob' | 'pulse' | 'rise';
}

type LandmarkData = Omit<AnimatedLandmark, 'object'>;

interface FloraSpawns {
  kelp: THREE.Matrix4[];
  grass: THREE.Matrix4[];
  coral: THREE.Matrix4[];
  rock: THREE.Matrix4[];
  anemone: THREE.Matrix4[];
}

/**
 * Forward direction of the ambient fish GLBs along their local X axis.
 * The models' longest axis is X and the head is assumed to be at +X:
 * the model forward vector is FISH_FORWARD_X_SIGN * (+X). Flip this single
 * constant to -1 if a screenshot check shows the fish swimming backwards.
 */
export const FISH_FORWARD_X_SIGN = 1;

/**
 * Forward direction of the animated ambient fish GLBs along their local
 * Z axis. The models' longest axis is Z and the head is assumed to be at
 * +Z: the model forward vector is ANIM_FORWARD_SIGN * (+Z). Flip this
 * single constant to -1 if a screenshot check shows the fish swimming
 * tail-first.
 */
const ANIM_FORWARD_SIGN = 1;

const FISH_ACTIVATION_RADIUS = 220;
const FISH_ACTIVATION_RADIUS_SQ = FISH_ACTIVATION_RADIUS * FISH_ACTIVATION_RADIUS;

interface KenneyPropSpec {
  /** Asset base name; on disk files carry a `nature-kit__` prefix (see loader fallback). */
  name: string;
  kind: 'rock' | 'plant';
  /** Number of clones to place for this prototype. */
  clones: number;
}

// Clone counts total 19 rocks + 18 plants when every prototype loads. The
// cliff_* pieces are deliberately excluded: in close-up they read as flat
// brown slabs/boards half-buried in the seabed, not rocks (verified by
// screenshot probe after the first ship). Their files stay in public/assets
// (documented in ASSETS.md) but are no longer scattered.
const KENNEY_PROP_SPECS: readonly KenneyPropSpec[] = [
  { name: 'ground_riverRocks', kind: 'rock', clones: 10 },
  { name: 'rock_largeA', kind: 'rock', clones: 9 },
  { name: 'plant_bush', kind: 'plant', clones: 9 },
  { name: 'plant_bushLarge', kind: 'plant', clones: 9 },
];

interface PropPlacement {
  x: number;
  z: number;
  yaw: number;
  /** Desired longest dimension in metres after Box3 normalisation. */
  target: number;
}

interface PropPlan {
  spec: KenneyPropSpec;
  placements: PropPlacement[];
}

interface AmbientFishSpec {
  /** File slug under assets/fish-glb/. */
  slug: string;
  /** creatures.json `size` for this scientific name; target length is this clamped to 0.8-7 m. */
  catalogSize: number;
}

// Target lengths derive from src/data/creatures.json `size` (by scientific
// name), clamped to 0.8-7 m: Boreogadus saida 0.25, Carcharodon carcharias 5.0,
// Chaenocephalus aceratus 0.5, Hippocampus kuda 0.2, Macropinna microstoma 0.15,
// Mobula birostris 7.0, Mola mola 2.5, Paracanthurus hepatus 0.31,
// Psychrolutes marcidus 0.3, Pterois volitans 0.38, Rhincodon typus 11.0,
// Thunnus albacares 1.8.
const AMBIENT_FISH_SPECS: readonly AmbientFishSpec[] = [
  { slug: 'boreogadus_saida', catalogSize: 0.25 },
  { slug: 'carcharodon_carcharias', catalogSize: 5.0 },
  { slug: 'chaenocephalus_aceratus', catalogSize: 0.5 },
  { slug: 'hippocampus_kuda', catalogSize: 0.2 },
  { slug: 'macropinna_microstoma', catalogSize: 0.15 },
  { slug: 'mobula_birostris', catalogSize: 7.0 },
  { slug: 'mola_mola', catalogSize: 2.5 },
  { slug: 'paracanthurus_hepatus', catalogSize: 0.31 },
  { slug: 'psychrolutes_marcidus', catalogSize: 0.3 },
  { slug: 'pterois_volitans', catalogSize: 0.38 },
  { slug: 'rhincodon_typus', catalogSize: 11.0 },
  { slug: 'thunnus_albacares', catalogSize: 1.8 },
];

interface AmbientFish {
  slug: string;
  /** Normalised body length in metres. */
  length: number;
  /** Outer transform group (yaw/roll/bob applied here), child of fishGroup. */
  group: THREE.Group;
  /** Centre of the circular swim path. */
  centre: THREE.Vector3;
  /** Centre depth (world y) before bob. */
  baseY: number;
  /** Swim circle radius in metres. */
  radius: number;
  /** Current angle on the swim circle. */
  angle: number;
  /** Signed angular speed in rad/s (sign = orbit direction). */
  signedAngularSpeed: number;
  /** Roll into the turn in radians, clamped to +/-0.2. */
  bank: number;
  bobPhase: number;
  bobFrequency: number;
  loaded: boolean;
}

interface AnimFishSpec {
  /** File base name under assets/fish-glb-anim/ (without `.glb`). */
  file: string;
  /** Snapshot slug (keeps animated fish distinguishable from static fish). */
  slug: string;
  /** Normalised body length in metres (pre-clamped to the 0.8-7 m band). */
  length: number;
}

// CC0 animated Quaternius GLBs (public/assets/fish-glb-anim/), each with a
// single `Swim` clip. Lengths follow the static-spec style (0.8-7 m).
const ANIM_FISH_SPECS: readonly AnimFishSpec[] = [
  { file: 'animatedfish__Shark', slug: 'anim:shark', length: 5 },
  { file: 'animatedfish__Manta-ray', slug: 'anim:manta-ray', length: 7 },
  { file: 'animatedfish__Dolphin', slug: 'anim:dolphin', length: 2.6 },
  { file: 'animatedfish__Fish1', slug: 'anim:fish1', length: 0.9 },
];

interface AnimFish {
  slug: string;
  /** Normalised body length in metres. */
  length: number;
  /** Outer transform group (yaw/bob applied here), child of fishGroup. */
  group: THREE.Group;
  /** Centre of the circular swim path. */
  centre: THREE.Vector3;
  /** Centre depth (world y) before bob. */
  baseY: number;
  /** Swim circle radius in metres. */
  radius: number;
  /** Current angle on the swim circle. */
  angle: number;
  /** Signed angular speed in rad/s (sign = orbit direction). */
  signedAngularSpeed: number;
  bobPhase: number;
  bobFrequency: number;
  loaded: boolean;
  /** Plays the GLB `Swim` clip; null when the GLB has no animation clips. */
  mixer: THREE.AnimationMixer | null;
}

export class OceanWorld {
  readonly scene = new THREE.Scene();
  readonly sun: THREE.DirectionalLight;
  readonly ambient: THREE.HemisphereLight;
  readonly fog: THREE.FogExp2;
  private noise2D: (x: number, y: number) => number;
  private rng: Rng;
  private chunks = new Map<string, Chunk>();
  private waterMaterial: THREE.ShaderMaterial;
  private waterMesh!: THREE.Mesh;
  private causticMaterial: THREE.ShaderMaterial;
  private snow: THREE.Points;
  private bubbles: THREE.Points;
  private shafts: THREE.Group;
  private shaftMaterials: THREE.ShaderMaterial[] = [];
  private swayMaterials: THREE.MeshStandardMaterial[] = [];
  private clock = 0;
  private dayPhase = 0.28;
  private nightFactor = 0;
  private currentZone: Zone = 'reef';
  currentScale = 1;
  tideY = 0;
  motionScale = 1;
  private fogDay = new THREE.Color('#2e8a99');
  private fogNight = new THREE.Color('#08283a');
  private scratch = new THREE.Object3D();
  private sharedGeometries: THREE.BufferGeometry[] = [];
  private sharedMaterials: THREE.Material[] = [];
  private iceMaterial: THREE.MeshStandardMaterial;
  private ventMaterial: THREE.MeshStandardMaterial;
  private ventGlowMaterial: THREE.MeshStandardMaterial;
  private iceGeometry: THREE.CylinderGeometry;
  private ventGeometry: THREE.ConeGeometry;
  private glowGeometry: THREE.SphereGeometry;
  private woodMaterial: THREE.MeshStandardMaterial;
  private bubbleMaterial: THREE.MeshBasicMaterial;
  private bubbleGeometry: THREE.SphereGeometry;
  private envSourceTexture: THREE.DataTexture | null = null;
  private envRenderTarget: THREE.WebGLCubeRenderTarget | null = null;
  private envDisposed = false;
  private propsGroup = new THREE.Group();
  private fishGroup = new THREE.Group();
  private gltfLoader: GLTFLoader | null = null;
  private glbDisposed = false;
  private propPlans: PropPlan[] = [];
  private propPrototypes: THREE.Object3D[] = [];
  private fishPrototypes: THREE.Object3D[] = [];
  private fishes: AmbientFish[] = [];
  private animFishPrototypes: THREE.Object3D[] = [];
  private animFishes: AnimFish[] = [];
  private fishAnchor = new THREE.Vector3(0, 0, 0);
  private propSway: Array<{ holder: THREE.Group; phase: number }> = [];
  private kelpGeometry: THREE.BufferGeometry;
  private grassGeometry: THREE.BufferGeometry;
  private coralGeometry: THREE.BufferGeometry;
  private rockGeometry: THREE.BufferGeometry;
  private anemoneGeometry: THREE.BufferGeometry;

  constructor(seed: number, renderer?: THREE.WebGLRenderer) {
    this.rng = new Rng(seed);
    this.noise2D = createNoise2D(() => this.rng.next());
    this.scene.background = this.fogDay.clone();
    this.fog = new THREE.FogExp2(this.fogDay.getHex(), 0.0062);
    this.scene.fog = this.fog;

    this.ambient = new THREE.HemisphereLight('#bdf0e6', '#0c3540', 1.45);
    this.scene.add(this.ambient);
    this.sun = new THREE.DirectionalLight('#fff0cf', 1.5);
    this.sun.position.set(120, 260, 80);
    this.scene.add(this.sun);
    const fill = new THREE.DirectionalLight('#5bbbd0', 0.35);
    fill.position.set(-140, 60, -120);
    this.scene.add(fill);

    this.waterMaterial = this.makeWaterMaterial();
    if (!debugFlags.has('noWater')) {
    const waterGeometry = new THREE.PlaneGeometry(4200, 4200, 96, 96);
    this.sharedGeometries.push(waterGeometry);
    this.sharedMaterials.push(this.waterMaterial);
    const water = new THREE.Mesh(waterGeometry, this.waterMaterial);
    this.waterMesh = water;
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.2;
    water.renderOrder = 2;
    this.scene.add(water);
    }

    this.causticMaterial = this.makeCausticMaterial();
    this.sharedMaterials.push(this.causticMaterial);
    const causticGeometry = new THREE.PlaneGeometry(1400, 1400, 1, 1);
    this.sharedGeometries.push(causticGeometry);
    const caustics = new THREE.Mesh(causticGeometry, this.causticMaterial);
    caustics.rotation.x = -Math.PI / 2;
    caustics.position.y = -4.5;
    caustics.renderOrder = 1;
    if (!debugFlags.has('noWater')) this.scene.add(caustics);

    this.shafts = new THREE.Group();
    this.scene.add(this.shafts);
    if (!debugFlags.has('noWater')) this.buildShafts();

    this.snow = this.makeParticles(1100, 0.055, '#d8f3e8', 0.5);
    this.bubbles = this.makeParticles(180, 0.11, '#e7fbff', 1.6);
    if (!debugFlags.has('noParticles')) this.scene.add(this.snow, this.bubbles);

    this.iceMaterial = new THREE.MeshStandardMaterial({ color: '#d9edf0', roughness: 0.5, flatShading: true, transparent: true, opacity: 0.82 });
    this.ventMaterial = new THREE.MeshStandardMaterial({ color: '#3d4650', roughness: 0.95, flatShading: true });
    this.ventGlowMaterial = new THREE.MeshStandardMaterial({
      color: '#e88b62', emissive: '#ff6a3c', emissiveIntensity: 1.1, roughness: 0.5,
    });
    this.iceGeometry = new THREE.CylinderGeometry(1, 0.9, 0.55, 7);
    this.ventGeometry = new THREE.ConeGeometry(1, 1, 6);
    this.glowGeometry = new THREE.SphereGeometry(0.45, 8, 6);
    this.woodMaterial = new THREE.MeshStandardMaterial({ color: '#5c4636', roughness: 0.95, flatShading: true });
    this.bubbleMaterial = new THREE.MeshBasicMaterial({ color: '#c9f2ec', transparent: true, opacity: 0.4, depthWrite: false });
    this.bubbleGeometry = new THREE.SphereGeometry(0.18, 6, 5);
    this.sharedMaterials.push(this.iceMaterial, this.ventMaterial, this.ventGlowMaterial, this.woodMaterial, this.bubbleMaterial);
    this.sharedGeometries.push(this.iceGeometry, this.ventGeometry, this.glowGeometry, this.bubbleGeometry);

    this.kelpGeometry = this.makeKelpGeometry();
    this.grassGeometry = this.makeGrassGeometry();
    this.coralGeometry = this.makeCoralGeometry();
    this.rockGeometry = this.makeRockGeometry();
    this.anemoneGeometry = this.makeAnemoneGeometry();

    this.rebuildChunks(0, 0);
    this.scene.add(this.propsGroup, this.fishGroup);
    // Placement plans are computed synchronously from forked seeded streams
    // so async load completion order can never change the layout.
    this.buildPropPlans();
    this.buildFishPlans();
    this.buildAnimFishPlans();
    void this.loadEnvironment(renderer);
    void this.loadKenneyProps();
    void this.loadAmbientFish();
    void this.loadAmbientAnimFish();
  }

  get time(): number {
    return this.clock;
  }

  get isNight(): boolean {
    return this.nightFactor > 0.5;
  }

  get night(): number {
    return this.nightFactor;
  }

  get zone(): Zone {
    return this.currentZone;
  }

  private makeWaterMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uSun: { value: new THREE.Vector3(0.5, 0.8, 0.3) },
        uNight: { value: 0 },
        uFogColor: { value: this.fogDay.clone() },
        uFogDensity: { value: 0.0062 },
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorld;
        varying vec3 vNormalW;
        void main() {
          vec3 p = position;
          float w = sin(p.x * 0.021 + uTime * 0.7) * 1.7
                  + sin(p.y * 0.034 - uTime * 0.9) * 1.2
                  + sin((p.x + p.y) * 0.011 + uTime * 0.45) * 2.3;
          p.z += w;
          vec4 world = modelMatrix * vec4(p, 1.0);
          vWorld = world.xyz;
          vNormalW = normalize(vec3(-cos(p.x * 0.021 + uTime * 0.7) * 0.12, -cos(p.y * 0.034 - uTime * 0.9) * 0.1, 1.0));
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uNight;
        uniform vec3 uSun;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        varying vec3 vWorld;
        varying vec3 vNormalW;
        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorld);
          float facing = abs(dot(normalize(vNormalW), viewDir));
          float ripples = sin(vWorld.x * 0.24 + uTime * 1.3) * sin(vWorld.z * 0.19 - uTime * 0.9);
          float glitter = pow(max(0.0, ripples), 7.0) * 0.35;
          vec3 dayColor = mix(vec3(0.16, 0.56, 0.66), vec3(0.62, 0.90, 0.90), facing * 0.55 + glitter);
          vec3 nightColor = mix(vec3(0.03, 0.14, 0.26), vec3(0.22, 0.44, 0.55), facing * 0.5 + glitter * 0.4);
          vec3 color = mix(dayColor, nightColor, uNight);
          float dist = length(cameraPosition - vWorld);
          float fogAmount = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
          color = mix(color, uFogColor, clamp(fogAmount, 0.0, 0.88));
          float alpha = gl_FrontFacing ? 0.82 : 0.42;
          gl_FragColor = vec4(color, alpha);
        }
      `,
    });
  }

  private makeCausticMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uNight: { value: 0 } },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorld;
        void main() {
          vUv = uv;
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uNight;
        varying vec2 vUv;
        varying vec3 vWorld;
        void main() {
          float a = sin(vWorld.x * 0.09 + uTime * 0.9 + sin(vWorld.z * 0.07));
          float b = sin(vWorld.z * 0.11 - uTime * 0.75 + sin(vWorld.x * 0.05));
          float c = pow(max(0.0, a * b), 3.0);
          float fade = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x)
                     * smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.75, vUv.y);
          float alpha = c * fade * (0.11 + uNight * 0.03);
          gl_FragColor = vec4(vec3(0.72, 0.96, 0.92), alpha);
        }
      `,
    });
  }

  private buildShafts(): void {
    const geometry = new THREE.PlaneGeometry(26, 190, 1, 1);
    this.sharedGeometries.push(geometry);
    for (let i = 0; i < 11; i += 1) {
      const material = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uNight: { value: 0 }, uPhase: { value: this.rng.range(0, 6.28) } },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uNight;
          uniform float uPhase;
          varying vec2 vUv;
          void main() {
            float horizontal = pow(1.0 - abs(vUv.x - 0.5) * 2.0, 2.2);
            float vertical = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
            float pulse = 0.75 + 0.25 * sin(uTime * 0.5 + uPhase);
            float alpha = horizontal * vertical * pulse * (0.10 - uNight * 0.09);
            gl_FragColor = vec4(vec3(0.78, 0.96, 0.86), alpha);
          }
        `,
      });
      this.shaftMaterials.push(material);
      this.sharedMaterials.push(material);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(this.rng.range(-300, 300), -70, this.rng.range(-300, 300));
      mesh.rotation.y = this.rng.range(-0.4, 0.4);
      mesh.rotation.z = this.rng.range(-0.15, 0.15);
      this.shafts.add(mesh);
    }
  }

  private makeParticles(count: number, size: number, color: string, speed: number): THREE.Points {
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = this.rng.range(-120, 120);
      positions[i * 3 + 1] = this.rng.range(-100, 8);
      positions[i * 3 + 2] = this.rng.range(-120, 120);
      phases[i] = this.rng.range(0, 6.28);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    this.sharedGeometries.push(geometry);
    const rgb = hexToRgb(color);
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uSize: { value: size },
        uColor: { value: new THREE.Vector3(rgb[0], rgb[1], rgb[2]) },
        uSpeed: { value: speed },
        uCenter: { value: new THREE.Vector3() },
        uNight: { value: 0 },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uSize;
        uniform float uSpeed;
        uniform vec3 uCenter;
        attribute float aPhase;
        varying float vFade;
        void main() {
          vec3 p = position;
          p.y = mod(p.y + uTime * uSpeed + aPhase + 110.0, 112.0) - 104.0;
          p.x = mod(p.x - uCenter.x + 120.0, 240.0) - 120.0 + uCenter.x;
          p.z = mod(p.z - uCenter.z + 120.0, 240.0) - 120.0 + uCenter.z;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = -mv.z;
          gl_PointSize = uSize * 320.0 / max(1.0, dist);
          gl_Position = projectionMatrix * mv;
          vFade = smoothstep(180.0, 20.0, dist) * smoothstep(1.5, 7.0, dist);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uNight;
        varying float vFade;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.05, length(d));
          vec3 c = mix(uColor, uColor * 0.55 + vec3(0.2, 0.45, 0.5), uNight);
          gl_FragColor = vec4(c, a * vFade * (0.45 + uNight * 0.4));
        }
      `,
    });
    this.sharedMaterials.push(material);
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    return points;
  }

  currentAt(x: number, z: number, time: number, out?: THREE.Vector3): THREE.Vector3 {
    const angle = this.noise2D(x * 0.005 + time * 0.015, z * 0.005) * Math.PI * 2;
    const strength = 0.18 + Math.abs(this.noise2D(x * 0.012, z * 0.012 + time * 0.01)) * 0.55;
    const flow = strength * this.currentScale;
    return (out ?? new THREE.Vector3()).set(Math.cos(angle) * flow, Math.sin(angle * 0.7) * flow * 0.18, Math.sin(angle) * flow);
  }

  seabedAt(x: number, z: number): number {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 80, z), new THREE.Vector3(0, -1, 0), 0, 240);
    (ray as THREE.Raycaster & { firstHitOnly?: boolean }).firstHitOnly = true;
    let best = -Infinity;
    for (const chunk of this.chunks.values()) {
      const hits = ray.intersectObject(chunk.terrain, false);
      if (hits.length > 0) best = Math.max(best, hits[0].point.y);
    }
    return best > -Infinity ? best : this.heightAt(x, z);
  }

  heightAt(x: number, z: number): number {
    const broad = this.noise2D(x * 0.0042, z * 0.0042) * 11;
    const detail = this.noise2D(x * 0.019, z * 0.019) * 2.8;
    const fine = this.noise2D(x * 0.07, z * 0.07) * 0.55;
    const radial = Math.sqrt(x * x + z * z);
    const reef = 24 * Math.exp(-(radial * radial) / (2 * 128 * 128));
    const trenchAxis = x - 380 - this.noise2D(z * 0.003, 4.2) * 60;
    const trench = -125 * Math.exp(-(trenchAxis * trenchAxis) / (2 * 85 * 85));
    const polar = 17 * smooth((-z - 250) / 170);
    return -31 + broad + detail + fine + reef + trench + polar;
  }

  zoneAt(x: number, z: number, depth: number): Zone {
    if (z < -300) return 'polar';
    if (depth > 95 || x > 280) return 'deep';
    if (Math.sqrt(x * x + z * z) < 190 && depth < 55) return 'reef';
    return 'open';
  }

  private chunkKey(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  private rebuildChunks(px: number, pz: number): void {
    const centerX = Math.floor(px / CHUNK_SIZE);
    const centerZ = Math.floor(pz / CHUNK_SIZE);
    const wanted = new Set<string>();
    for (let dx = -CHUNK_RADIUS; dx <= CHUNK_RADIUS; dx += 1) {
      for (let dz = -CHUNK_RADIUS; dz <= CHUNK_RADIUS; dz += 1) {
        wanted.add(this.chunkKey(centerX + dx, centerZ + dz));
      }
    }
    for (const [key, chunk] of this.chunks) {
      if (wanted.has(key)) continue;
      this.scene.remove(chunk.group);
      this.disposeGroup(chunk.group, chunk.swayMaterials);
      this.chunks.delete(key);
    }
    for (const key of wanted) {
      if (this.chunks.has(key) || debugFlags.has('noChunks')) continue;
      const [cx, cz] = key.split(',').map(Number);
      const chunk = this.buildChunk(cx, cz);
      this.chunks.set(key, chunk);
      for (const material of chunk.swayMaterials) this.swayMaterials.push(material);
      this.scene.add(chunk.group);
    }
  }

  private buildChunk(cx: number, cz: number): Chunk {
    const rng = new Rng(hashString(`chunk-${cx}-${cz}`) ^ 0x51ed270b);
    const group = new THREE.Group();
    const originX = cx * CHUNK_SIZE;
    const originZ = cz * CHUNK_SIZE;
    const geometry = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, CHUNK_SEGMENTS, CHUNK_SEGMENTS);
    geometry.rotateX(-Math.PI / 2);
    const positions = geometry.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(positions.count * 3);
    const sand = new THREE.Color('#c9bb92');
    const paleSand = new THREE.Color('#e3d7b2');
    const reef = new THREE.Color('#a9c7a4');
    const rock = new THREE.Color('#607f87');
    const abyss = new THREE.Color('#2c4a5e');
    const ice = new THREE.Color('#bcd8dc');
    const color = new THREE.Color();
    for (let i = 0; i < positions.count; i += 1) {
      const wx = originX + positions.getX(i);
      const wz = originZ + positions.getZ(i);
      const h = this.heightAt(wx, wz);
      positions.setY(i, h);
      const radial = Math.sqrt(wx * wx + wz * wz);
      const shallow = clamp01((h + 55) / 48);
      color.copy(abyss).lerp(rock, smooth(clamp01((h + 130) / 90)));
      color.lerp(sand, smooth(shallow));
      color.lerp(paleSand, smooth(clamp01((h + 14) / 18)) * 0.75);
      const reefMask = Math.exp(-(radial * radial) / (2 * 145 * 145)) * smooth((h + 30) / 20);
      color.lerp(reef, reefMask * 0.65);
      color.lerp(ice, smooth((-wz - 290) / 120) * 0.7);
      const variation = 0.9 + rng.next() * 0.2;
      colors[i * 3] = color.r * variation;
      colors[i * 3 + 1] = color.g * variation;
      colors[i * 3 + 2] = color.b * variation;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundsTree();
    const material = this.makeTerrainMaterial();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(originX, 0, originZ);
    group.add(mesh);

    const flora = debugFlags.has('noFlora')
      ? { kelp: [], grass: [], coral: [], rock: [], anemone: [] }
      : this.makeFloraSpawns(rng, cx, cz);
    const swayMaterials: THREE.MeshStandardMaterial[] = [];
    this.addFloraInstances(group, flora.kelp, this.kelpGeometry, '#4e9c7d', rng, swayMaterials, true);
    this.addFloraInstances(group, flora.grass, this.grassGeometry, '#6fb98f', rng, swayMaterials, true);
    this.addFloraInstances(group, flora.coral, this.coralGeometry, '#e39a86', rng, swayMaterials, false, true);
    this.addFloraInstances(group, flora.rock, this.rockGeometry, '#607e84', rng, swayMaterials, false, true);
    this.addFloraInstances(group, flora.anemone, this.anemoneGeometry, '#d293b4', rng, swayMaterials, false, true);
    this.addLandmarks(group, rng, originX, originZ);
    return { key: this.chunkKey(cx, cz), cx, cz, group, swayMaterials, terrain: mesh };
  }

  private makeTerrainMaterial(): THREE.MeshStandardMaterial {
    const material = new CustomShaderMaterial({
      baseMaterial: THREE.MeshStandardMaterial,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
          csm_Position = position;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uNight;
        varying vec3 vWorldPos;
        void main() {
          float wave = sin(vWorldPos.x * 0.14 + uTime * 0.8) * sin(vWorldPos.z * 0.12 - uTime * 0.6);
          float caustic = pow(max(0.0, wave), 4.0);
          csm_DiffuseColor.rgb += vec3(0.28, 0.52, 0.46) * caustic * 0.28 * (1.0 - uNight * 0.75);
          float bloom = 0.5 + 0.5 * sin(uTime * 0.035 + vWorldPos.x * 0.004);
          csm_DiffuseColor.rgb += vec3(0.08, 0.015, 0.05) * bloom * 0.35;
        }
      `,
      uniforms: {
        uTime: { value: this.clock },
        uNight: { value: this.nightFactor },
      },
      vertexColors: true,
      roughness: 0.96,
      metalness: 0,
      flatShading: true,
    });
    return material as unknown as THREE.MeshStandardMaterial;
  }

  private addLandmarks(group: THREE.Group, rng: Rng, originX: number, originZ: number): void {
    if (originZ < -240) {
      const count = 4 + rng.int(0, 5);
      for (let i = 0; i < count; i += 1) {
        const x = originX + rng.range(-CHUNK_SIZE / 2, CHUNK_SIZE / 2);
        const z = originZ + rng.range(-CHUNK_SIZE / 2, CHUNK_SIZE / 2);
        const radius = rng.range(3, 10);
        const floe = new THREE.Mesh(this.iceGeometry, this.iceMaterial);
        floe.scale.set(radius, rng.range(0.6, 1.4), radius * rng.range(0.7, 1.1));
        floe.position.set(x, -0.35, z);
        floe.rotation.y = rng.range(0, Math.PI * 2);
        floe.userData.landmark = { baseY: floe.position.y, phase: rng.range(0, 6.28), kind: 'bob' } satisfies LandmarkData;
        group.add(floe);
      }
    }
    if (originX > 180) {
      const count = 1 + rng.int(0, 2);
      for (let i = 0; i < count; i += 1) {
        const x = originX + rng.range(-CHUNK_SIZE / 2, CHUNK_SIZE / 2);
        const z = originZ + rng.range(-CHUNK_SIZE / 2, CHUNK_SIZE / 2);
        const floor = this.heightAt(x, z);
        if (floor > -70) continue;
        const height = rng.range(5, 11);
        const chimney = new THREE.Mesh(this.ventGeometry, this.ventMaterial);
        chimney.scale.set(rng.range(1.4, 2.8), height, rng.range(1.4, 2.8));
        chimney.position.set(x, floor + height * 0.5, z);
        chimney.rotation.y = rng.range(0, Math.PI * 2);
        group.add(chimney);
        const glow = new THREE.Mesh(this.glowGeometry, this.ventGlowMaterial);
        glow.position.set(x, floor + height, z);
        glow.userData.landmark = { baseY: glow.position.y, phase: rng.range(0, 6.28), kind: 'pulse' } satisfies LandmarkData;
        group.add(glow);
        for (let bubble = 0; bubble < 5; bubble += 1) {
          const puff = new THREE.Mesh(this.bubbleGeometry, this.bubbleMaterial);
          puff.position.set(x + rng.range(-1, 1), floor + height + rng.range(0, 2), z + rng.range(-1, 1));
          puff.userData.landmark = { baseY: puff.position.y, phase: rng.range(0, 1), kind: 'rise' } satisfies LandmarkData;
          group.add(puff);
        }
      }
    }
    if (originX > -220 && originX < 240 && originZ > -240 && rng.chance(0.55)) {
      const x = originX + rng.range(-50, 50);
      const z = originZ + rng.range(-50, 50);
      const floor = this.heightAt(x, z);
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 7, 6), this.woodMaterial);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = rng.range(0, Math.PI);
      log.position.set(x, floor + 0.5, z);
      group.add(log);
    }
    if (originX > -120 && originX < 220 && originZ > -220 && rng.chance(0.06)) {
      const x = originX + rng.range(-40, 40);
      const z = originZ + rng.range(-40, 40);
      const floor = this.heightAt(x, z);
      const wreck = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(13, 3.5, 4.5), this.woodMaterial);
      hull.position.y = 1.4;
      hull.rotation.z = 0.14;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 9, 6), this.woodMaterial);
      mast.position.set(1, 5.2, 0);
      mast.rotation.z = 0.28;
      wreck.add(hull, mast);
      wreck.position.set(x, floor + 0.4, z);
      wreck.rotation.y = rng.range(0, Math.PI * 2);
      group.add(wreck);
    }
  }

  private makeFloraSpawns(rng: Rng, cx: number, cz: number): FloraSpawns {
    const spawns: FloraSpawns = { kelp: [], grass: [], coral: [], rock: [], anemone: [] };
    const count = 190;
    for (let i = 0; i < count; i += 1) {
      const x = cx * CHUNK_SIZE + rng.range(-CHUNK_SIZE / 2, CHUNK_SIZE / 2);
      const z = cz * CHUNK_SIZE + rng.range(-CHUNK_SIZE / 2, CHUNK_SIZE / 2);
      const y = this.heightAt(x, z);
      const depth = -y;
      const radial = Math.sqrt(x * x + z * z);
      const reefWeight = Math.exp(-(radial * radial) / (2 * 200 * 200));
      this.scratch.position.set(x, y, z);
      this.scratch.rotation.set(0, rng.range(0, Math.PI * 2), 0);
      const roll = rng.next();
      if (depth < 34 && roll < 0.42 + reefWeight * 0.2) {
        this.scratch.scale.set(rng.range(0.6, 1.5), rng.range(0.7, 2.2), rng.range(0.6, 1.5));
        spawns.coral.push(this.scratch.matrix.clone().compose(this.scratch.position, this.scratch.quaternion, this.scratch.scale));
      } else if (depth < 60 && roll < 0.72) {
        this.scratch.scale.set(rng.range(0.6, 1.4), rng.range(0.7, 2.4), rng.range(0.6, 1.4));
        spawns.grass.push(this.scratch.matrix.clone().compose(this.scratch.position, this.scratch.quaternion, this.scratch.scale));
      } else if (depth < 85 && roll < 0.84) {
        this.scratch.scale.set(rng.range(0.7, 1.3), rng.range(1.0, 3.4), rng.range(0.7, 1.3));
        spawns.kelp.push(this.scratch.matrix.clone().compose(this.scratch.position, this.scratch.quaternion, this.scratch.scale));
      } else if (depth < 45 && roll < 0.9) {
        this.scratch.scale.setScalar(rng.range(0.7, 1.8));
        spawns.anemone.push(this.scratch.matrix.clone().compose(this.scratch.position, this.scratch.quaternion, this.scratch.scale));
      } else {
        this.scratch.scale.set(rng.range(0.8, 3.4), rng.range(0.5, 2.2), rng.range(0.8, 3.4));
        spawns.rock.push(this.scratch.matrix.clone().compose(this.scratch.position, this.scratch.quaternion, this.scratch.scale));
      }
    }
    return spawns;
  }

  private makeKelpGeometry(): THREE.BufferGeometry {
    const geometry = new THREE.CylinderGeometry(0.06, 0.22, 9, 5, 6, true);
    geometry.translate(0, 4.5, 0);
    this.sharedGeometries.push(geometry);
    return geometry;
  }

  private makeGrassGeometry(): THREE.BufferGeometry {
    const geometry = new THREE.ConeGeometry(0.35, 2.2, 4, 1);
    geometry.translate(0, 1.1, 0);
    this.sharedGeometries.push(geometry);
    return geometry;
  }

  private makeCoralGeometry(): THREE.BufferGeometry {
    const geometry = new THREE.IcosahedronGeometry(1.1, 1);
    geometry.scale(1.1, 1.5, 0.9);
    geometry.translate(0, 1.1, 0);
    this.sharedGeometries.push(geometry);
    return geometry;
  }

  private makeRockGeometry(): THREE.BufferGeometry {
    const geometry = new THREE.DodecahedronGeometry(1, 0);
    geometry.translate(0, 0.3, 0);
    this.sharedGeometries.push(geometry);
    return geometry;
  }

  private makeAnemoneGeometry(): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.9, 0.5, 0.7, 9, 1)];
    for (let i = 0; i < 9; i += 1) {
      const angle = (i / 9) * Math.PI * 2;
      const tentacle = new THREE.ConeGeometry(0.09, 1.5 + (i % 3) * 0.25, 4);
      tentacle.translate(Math.cos(angle) * 0.42, 1.0, Math.sin(angle) * 0.42);
      parts.push(tentacle);
    }
    const merged = mergeGeometries(parts, false) ?? parts[0];
    if (merged !== parts[0]) parts[0].dispose();
    for (const part of parts) if (part !== merged) part.dispose();
    this.sharedGeometries.push(merged);
    return merged;
  }

  private addFloraInstances(
    group: THREE.Group,
    matrices: THREE.Matrix4[],
    geometry: THREE.BufferGeometry,
    color: string,
    rng: Rng,
    swayMaterials: THREE.MeshStandardMaterial[],
    sway: boolean,
    enhanced = false,
  ): void {
    if (matrices.length === 0) return;
    const material = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.85,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    if (sway) {
      material.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = { value: this.clock };
        shader.uniforms.uFlow = { value: this.currentScale };
        shader.vertexShader = `uniform float uTime;\nuniform float uFlow;\n${shader.vertexShader}`;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           #ifdef USE_INSTANCING
             float phase = instanceMatrix[3].x * 0.09 + instanceMatrix[3].z * 0.07;
           #else
             float phase = 0.0;
           #endif
           float bend = max(0.0, transformed.y);
            transformed.x += sin(uTime * 1.15 + phase) * bend * 0.055 * uFlow;
            transformed.z += cos(uTime * 0.86 + phase * 1.3) * bend * 0.045 * uFlow;`,
        );
        material.userData.shader = shader;
        swayMaterials.push(material);
      };
    }
    if (enhanced) {
      const instances = new InstancedMesh2(geometry, material, { capacity: matrices.length });
      instances.perObjectFrustumCulled = true;
      for (let i = 0; i < matrices.length; i += 1) {
        instances.setMatrixAt(i, matrices[i]);
        instances.setColorAt(i, new THREE.Color(color).multiplyScalar(0.82 + rng.next() * 0.35));
      }
      group.add(instances);
      return;
    }
    const instances = new THREE.InstancedMesh(geometry, material, matrices.length);
    for (let i = 0; i < matrices.length; i += 1) {
      const matrix = matrices[i];
      const tint = 0.82 + rng.next() * 0.35;
      instances.setMatrixAt(i, matrix);
      instances.setColorAt(i, new THREE.Color(color).multiplyScalar(tint));
    }
    instances.instanceMatrix.needsUpdate = true;
    if (instances.instanceColor) instances.instanceColor.needsUpdate = true;
    group.add(instances);
  }

  private disposeGroup(group: THREE.Group, extraMaterials: THREE.MeshStandardMaterial[]): void {
    group.traverse((object) => {
      const mesh = object as THREE.Mesh & { dispose?: () => void };
      if (typeof mesh.dispose === 'function') mesh.dispose();
      if (mesh.geometry && !this.sharedGeometries.includes(mesh.geometry)) {
        (mesh.geometry as unknown as { disposeBoundsTree?: () => void }).disposeBoundsTree?.();
        mesh.geometry.dispose();
      }
      const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const material of materials) {
        if (!this.sharedMaterials.includes(material) && !extraMaterials.includes(material as THREE.MeshStandardMaterial)) material.dispose();
      }
    });
    for (const material of extraMaterials) material.dispose();
    const index = this.swayMaterials.filter((item) => extraMaterials.includes(item));
    for (const material of index) {
      const at = this.swayMaterials.indexOf(material);
      if (at >= 0) this.swayMaterials.splice(at, 1);
    }
  }

  update(dt: number, playerPosition: THREE.Vector3): void {
    const motionDt = dt * this.motionScale;
    this.clock += motionDt;
    this.tideY = Math.sin(this.clock * 0.055) * 0.55;
    this.dayPhase = (this.dayPhase + motionDt / 420) % 1;
    const sunAngle = this.dayPhase * Math.PI * 2;
    const elevation = Math.sin(sunAngle);
    this.sun.position.set(Math.cos(sunAngle) * 220, 80 + elevation * 200, Math.sin(sunAngle) * 120);
    const daylight = clamp01(elevation * 1.8 + 0.35);
    this.nightFactor = damp(this.nightFactor, 1 - daylight, 1.6, dt);
    this.sun.intensity = lerp(0.18, 1.55, daylight);
    this.sun.color.set(daylight > 0.5 ? '#fff0cf' : '#8fb6d0');
    this.ambient.intensity = lerp(0.55, 1.5, daylight);
    this.fog.color.copy(this.fogNight).lerp(this.fogDay, daylight);
    this.fog.density = lerp(0.0088, 0.0058, daylight);
    (this.scene.background as THREE.Color).copy(this.fog.color);

    const depth = clamp(-playerPosition.y, 0, 400);
    this.currentZone = this.zoneAt(playerPosition.x, playerPosition.z, depth);
    const depthDark = clamp01(depth / 150);
    this.fog.density += depthDark * 0.0035;
    const zoneTint = this.currentZone === 'polar' ? new THREE.Color('#7fb4c4')
      : this.currentZone === 'deep' ? new THREE.Color('#123d59')
        : this.currentZone === 'open' ? new THREE.Color('#2b7f96')
          : new THREE.Color('#3e9aa1');
    this.fog.color.lerp(zoneTint, 0.18 + depthDark * 0.22);

    if (this.waterMesh) this.waterMesh.position.y = 0.2 + this.tideY;
    this.waterMaterial.uniforms.uTime.value = this.clock;
    this.waterMaterial.uniforms.uNight.value = this.nightFactor;
    (this.waterMaterial.uniforms.uFogColor.value as THREE.Color).copy(this.fog.color);
    this.waterMaterial.uniforms.uFogDensity.value = this.fog.density;
    this.causticMaterial.uniforms.uTime.value = this.clock;
    this.causticMaterial.uniforms.uNight.value = this.nightFactor;
    for (const material of this.shaftMaterials) {
      material.uniforms.uTime.value = this.clock;
      material.uniforms.uNight.value = this.nightFactor + depthDark * 0.4;
    }
    for (const material of this.swayMaterials) {
      const shader = material.userData.shader as { uniforms?: Record<string, { value: number }> } | undefined;
      if (shader?.uniforms?.uTime) shader.uniforms.uTime.value = this.clock;
      if (shader?.uniforms?.uFlow) shader.uniforms.uFlow.value = this.currentScale;
      if (shader?.uniforms?.uNight) shader.uniforms.uNight.value = this.nightFactor;
    }
    for (const chunk of this.chunks.values()) {
      for (const object of chunk.group.children) {
        const landmark = object.userData.landmark as LandmarkData | undefined;
        if (!landmark) continue;
        if (landmark.kind === 'bob') object.position.y = landmark.baseY + Math.sin(this.clock * 0.55 + landmark.phase) * 0.16;
        else if (landmark.kind === 'rise') object.position.y = landmark.baseY + ((this.clock * 0.65 + landmark.phase) % 1) * 7;
        else object.scale.setScalar(1 + Math.sin(this.clock * 1.7 + landmark.phase) * 0.16);
      }
      const terrainUniforms = (chunk.terrain.material as unknown as { uniforms?: Record<string, { value: number }> }).uniforms;
      if (terrainUniforms?.uTime) {
        terrainUniforms.uTime.value = this.clock;
        if (terrainUniforms.uNight) terrainUniforms.uNight.value = this.nightFactor;
      }
      for (const material of chunk.swayMaterials) {
        const shader = material.userData.shader as { uniforms?: Record<string, { value: number }> } | undefined;
        if (shader?.uniforms?.uTime) shader.uniforms.uTime.value = this.clock;
      if (shader?.uniforms?.uFlow) shader.uniforms.uFlow.value = this.currentScale;
      if (shader?.uniforms?.uNight) shader.uniforms.uNight.value = this.nightFactor;
      }
      chunk.group.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!(mesh as unknown as { isMesh?: boolean }).isMesh) return;
        const shader = (mesh.material as THREE.Material | undefined)?.userData?.shader as { uniforms?: Record<string, { value: number }> } | undefined;
        if (shader?.uniforms?.uTime) shader.uniforms.uTime.value = this.clock;
      if (shader?.uniforms?.uFlow) shader.uniforms.uFlow.value = this.currentScale;
      if (shader?.uniforms?.uNight) shader.uniforms.uNight.value = this.nightFactor;
      });
    }
    for (const points of [this.snow, this.bubbles]) {
      const material = points.material as THREE.ShaderMaterial;
      material.uniforms.uTime.value = this.clock;
      material.uniforms.uNight.value = this.nightFactor;
      (material.uniforms.uCenter.value as THREE.Vector3).copy(playerPosition);
    }
    (this.snow.material as THREE.ShaderMaterial).uniforms.uSize.value = 0.055 + depthDark * 0.035;
    for (const shaft of this.shafts.children) {
      if (shaft.position.x < playerPosition.x - 380) shaft.position.x += 760;
      if (shaft.position.x > playerPosition.x + 380) shaft.position.x -= 760;
      if (shaft.position.z < playerPosition.z - 380) shaft.position.z += 760;
      if (shaft.position.z > playerPosition.z + 380) shaft.position.z -= 760;
    }
    this.updateAmbientFish(motionDt, playerPosition);
    // Kenney plant sway (#21): driven by this.clock exactly like the landmark
    // bob/pulse above, so it inherits the motionScale gating via motionDt
    // (frozen at motionScale 0, slowed at 0.25 under reduced motion).
    for (const plant of this.propSway) {
      plant.holder.rotation.z = Math.sin(this.clock * 0.8 + plant.phase) * 0.045;
    }
    this.rebuildChunks(playerPosition.x, playerPosition.z);
  }

  getWeather(depth: number): { zone: Zone; depth: number; daylight: number; temperature: number } {
    return {
      zone: this.currentZone,
      depth,
      daylight: 1 - this.nightFactor,
      temperature: this.currentZone === 'polar' ? 2 : this.currentZone === 'deep' ? 5 : this.currentZone === 'reef' ? 26 : 19,
    };
  }

  getDayPhase(): number {
    return this.dayPhase;
  }

  private getGltfLoader(): GLTFLoader {
    if (!this.gltfLoader) {
      const loader = new GLTFLoader();
      // Kenney props require EXT_meshopt_compression; fish GLBs use it too.
      loader.setMeshoptDecoder(MeshoptDecoder);
      this.gltfLoader = loader;
    }
    return this.gltfLoader;
  }

  private async loadGltfWithFallback(urls: readonly string[]): Promise<GLTF> {
    let lastError: unknown;
    for (const url of urls) {
      try {
        return await this.getGltfLoader().loadAsync(url);
      } catch (e: unknown) {
        lastError = e;
      }
    }
    throw lastError;
  }

  private buildPropPlans(): void {
    const rng = this.rng.fork(0x2f6e2b1);
    this.propPlans = KENNEY_PROP_SPECS.map((spec) => {
      const placements: PropPlacement[] = [];
      let attempts = 0;
      while (placements.length < spec.clones && attempts < spec.clones * 12) {
        attempts += 1;
        const angle = rng.range(0, Math.PI * 2);
        const radius = Math.sqrt(rng.next()) * 130;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        if (Math.hypot(x, z) < 10) continue; // keep the spawn area clear
        placements.push({
          x,
          z,
          yaw: rng.range(0, Math.PI * 2),
          target: spec.kind === 'rock' ? rng.range(2.5, 6) : rng.range(1.2, 2.8),
        });
      }
      return { spec, placements };
    });
  }

  private buildFishPlans(): void {
    const rng = this.rng.fork(0x51ed270b);
    for (const spec of AMBIENT_FISH_SPECS) {
      const length = clamp(spec.catalogSize, 0.8, 7);
      // Angular speed ~1.5/length rad/s (bigger fish orbit slower), capped so
      // the clamped 0.8 m species do not spin implausibly fast.
      const angularSpeed = clamp(1.5 / length, 0.08, 0.45);
      for (let i = 0; i < 2; i += 1) {
        const angle = rng.range(0, Math.PI * 2);
        // Bias centres toward the spawn/early-wander area (median ~30 m):
        // a uniform disc put most fish beyond view distance of a new player.
        const centreRadius = Math.pow(rng.next(), 1.6) * 95;
        const cx = Math.cos(angle) * centreRadius;
        const cz = Math.sin(angle) * centreRadius;
        // World y: surface is ~0 (water mesh at y=0.2 + tide). Keep the centre
        // 3 m off seabed/surface, plus 0.6 m margin for the bob so the bob
        // itself stays inside the seabed+3 .. surface-3 band when possible.
        const seabed = this.heightAt(cx, cz);
        const lo = seabed + 3.6;
        const hi = -3.6;
        // Bias toward the upper water column (where the camera usually is):
        // pow(u, 1.4) skews the pick toward hi (near-surface) while still
        // scattering some fish deeper.
        const baseY = hi > lo ? hi - (hi - lo) * Math.pow(rng.next(), 1.4) : (lo + hi) / 2;
        const signedAngularSpeed = angularSpeed * rng.sign();
        const group = new THREE.Group();
        // Yaw first, then roll about the (local) forward X axis.
        group.rotation.order = 'YXZ';
        const fish: AmbientFish = {
          slug: spec.slug,
          length,
          group,
          centre: new THREE.Vector3(cx, baseY, cz),
          baseY,
          radius: rng.range(5, 13),
          angle: rng.range(0, Math.PI * 2),
          signedAngularSpeed,
          // Bank into the turn proportional to turn rate, clamped to +/-0.2 rad.
          bank: clamp(signedAngularSpeed * 0.9, -0.2, 0.2),
          bobPhase: rng.range(0, Math.PI * 2),
          bobFrequency: rng.range(0.25, 0.5),
          loaded: false,
        };
        this.fishes.push(fish);
        this.fishGroup.add(group);
        this.placeFish(fish);
      }
    }
  }

  private buildAnimFishPlans(): void {
    // Forked stream adjacent to the static-fish fork (0x51ed270b): the two
    // plan sets never interfere with each other's layouts.
    const rng = this.rng.fork(0x51ed270c);
    for (const spec of ANIM_FISH_SPECS) {
      const length = spec.length;
      // Angular speed ~1.5/length rad/s (bigger fish orbit slower), capped
      // like buildFishPlans so small species do not spin implausibly fast.
      const angularSpeed = clamp(1.5 / length, 0.08, 0.45);
      for (let i = 0; i < 2; i += 1) {
        const centreAngle = rng.range(0, Math.PI * 2);
        // Bias centres toward the spawn/early-wander area like the static
        // recentring fix (median ~25 m), so animated fish start in view.
        const centreRadius = Math.pow(rng.next(), 1.6) * 70;
        const cx = Math.cos(centreAngle) * centreRadius;
        const cz = Math.sin(centreAngle) * centreRadius;
        // Same water-column band recipe as buildFishPlans: 3 m off
        // seabed/surface plus 0.6 m bob margin, pow-biased near-surface.
        const seabed = this.heightAt(cx, cz);
        const lo = seabed + 3.6;
        const hi = -3.6;
        const baseY = hi > lo ? hi - (hi - lo) * Math.pow(rng.next(), 1.4) : (lo + hi) / 2;
        const signedAngularSpeed = angularSpeed * rng.sign();
        const group = new THREE.Group();
        group.rotation.order = 'YXZ';
        const fish: AnimFish = {
          slug: spec.slug,
          length,
          group,
          centre: new THREE.Vector3(cx, baseY, cz),
          baseY,
          radius: rng.range(6, 14),
          angle: rng.range(0, Math.PI * 2),
          signedAngularSpeed,
          bobPhase: rng.range(0, Math.PI * 2),
          bobFrequency: rng.range(0.25, 0.5),
          loaded: false,
          mixer: null,
        };
        this.animFishes.push(fish);
        this.fishGroup.add(group);
        this.placeAnimFish(fish);
      }
    }
  }

  private placeAnimFish(fish: AnimFish): void {
    const x = fish.centre.x + Math.cos(fish.angle) * fish.radius;
    const z = fish.centre.z + Math.sin(fish.angle) * fish.radius;
    const y = fish.baseY + Math.sin(this.clock * fish.bobFrequency + fish.bobPhase) * 0.6;
    // Tangent velocity of the circular swim (sign included in angular speed).
    const vx = -Math.sin(fish.angle) * fish.signedAngularSpeed;
    const vz = Math.cos(fish.angle) * fish.signedAngularSpeed;
    const speed = Math.hypot(vx, vz) || 1;
    const dirX = vx / speed;
    const dirZ = vz / speed;
    fish.group.position.set(x, y, z);
    // Yaw only (the Swim clip provides the body motion; no sway/bank here).
    // rotation.y maps local +Z to (sin, 0, cos), so atan2(dirX, dirZ) aims
    // the model's +Z forward along the tangent -- unlike the static fish,
    // whose forward is +X. ANIM_FORWARD_SIGN flips the heading 180 degrees.
    fish.group.rotation.y = Math.atan2(dirX * ANIM_FORWARD_SIGN, dirZ * ANIM_FORWARD_SIGN);
  }

  private placeFish(fish: AmbientFish): void {
    const x = fish.centre.x + Math.cos(fish.angle) * fish.radius;
    const z = fish.centre.z + Math.sin(fish.angle) * fish.radius;
    const y = fish.baseY + Math.sin(this.clock * fish.bobFrequency + fish.bobPhase) * 0.6;
    // Tangent velocity of the circular swim (sign included in angular speed).
    const vx = -Math.sin(fish.angle) * fish.signedAngularSpeed;
    const vz = Math.cos(fish.angle) * fish.signedAngularSpeed;
    const dirX = vx * FISH_FORWARD_X_SIGN;
    const dirZ = vz * FISH_FORWARD_X_SIGN;
    fish.group.position.set(x, y, z);
    // Tail sway (#19): yaw oscillation whose frequency scales inversely with
    // body length (small fish sway faster), reusing the existing per-fish
    // bobPhase so buildFishPlans consumes no extra RNG. Derived purely from
    // this.clock, so it inherits the motionScale freeze/slowdown.
    const swayFreq = clamp(4 / fish.length, 0.9, 3.2);
    const yawOffset = Math.sin(this.clock * swayFreq * 2 + fish.bobPhase) * 0.055 * (0.5 + 0.5 * Math.min(fish.length, 3) / 3);
    // rotation.y maps local +X to (cos, 0, -sin); solve for the heading yaw.
    fish.group.rotation.y = Math.atan2(-dirZ, dirX) + yawOffset;
    fish.group.rotation.x = fish.bank;
    // Pitch (#20) tied to the same bob cycle as the vertical bob above.
    fish.group.rotation.z = Math.cos(this.clock * fish.bobFrequency + fish.bobPhase) * 0.07;
  }

  /** Diagnostic snapshot of the ambient GLB fish (used by the audit hook/tests). */
  ambientFishSnapshot(): Array<{
    slug: string;
    loaded: boolean;
    length: number;
    centre: [number, number, number];
    position: [number, number, number];
    radius: number;
    /** Unit tangent direction of travel on the swim circle (model-independent). */
    velocity: [number, number];
  }> {
    const staticEntries = this.fishes.map((fish) => {
      const vx = -Math.sin(fish.angle) * fish.signedAngularSpeed;
      const vz = Math.cos(fish.angle) * fish.signedAngularSpeed;
      const sp = Math.hypot(vx, vz) || 1;
      return {
        slug: fish.slug,
        loaded: fish.loaded,
        length: fish.length,
        centre: [fish.centre.x, fish.centre.y, fish.centre.z] as [number, number, number],
        position: [fish.group.position.x, fish.group.position.y, fish.group.position.z] as [number, number, number],
        radius: fish.radius,
        velocity: [vx / sp, vz / sp] as [number, number],
      };
    });
    const animEntries = this.animFishes.map((fish) => {
      const vx = -Math.sin(fish.angle) * fish.signedAngularSpeed;
      const vz = Math.cos(fish.angle) * fish.signedAngularSpeed;
      const sp = Math.hypot(vx, vz) || 1;
      return {
        slug: fish.slug,
        loaded: fish.loaded,
        length: fish.length,
        centre: [fish.centre.x, fish.centre.y, fish.centre.z] as [number, number, number],
        position: [fish.group.position.x, fish.group.position.y, fish.group.position.z] as [number, number, number],
        radius: fish.radius,
        velocity: [vx / sp, vz / sp] as [number, number],
      };
    });
    return [...staticEntries, ...animEntries];
  }

  private updateAmbientFish(motionDt: number, playerPosition: THREE.Vector3): void {
    // Follow-the-player re-anchor: fish centres are planned within ~95 m of
    // the origin (buildFishPlans), so without this they are left behind when
    // the player travels far. Checked once per update call (updateAmbientFish
    // runs once per OceanWorld.update): while the player stays within 160 m
    // horizontally of the anchor this is a no-op. Beyond 160 m, shift every
    // fish by the anchor->player delta and re-pick its depth band for the new
    // centre using the same recipe as buildFishPlans (with this.rng).
    const anchorDx = playerPosition.x - this.fishAnchor.x;
    const anchorDz = playerPosition.z - this.fishAnchor.z;
    if (anchorDx * anchorDx + anchorDz * anchorDz > 160 * 160) {
      // Shared per-fish shift: both arrays have the same centre/baseY shape.
      // Static fish shift first, so their this.rng draws (and therefore the
      // static layout behaviour) are unchanged; animated fish draw after.
      const shiftFish = (fish: { centre: THREE.Vector3; baseY: number }): void => {
        fish.centre.x += anchorDx;
        fish.centre.z += anchorDz;
        const seabed = this.heightAt(fish.centre.x, fish.centre.z);
        const lo = seabed + 3.6;
        const hi = -3.6;
        fish.baseY = hi > lo ? hi - (hi - lo) * Math.pow(this.rng.next(), 1.4) : (lo + hi) / 2;
        fish.centre.y = fish.baseY;
      };
      for (const fish of this.fishes) shiftFish(fish);
      for (const fish of this.animFishes) shiftFish(fish);
      this.fishAnchor.set(playerPosition.x, 0, playerPosition.z);
      for (const fish of this.fishes) {
        if (fish.loaded) this.placeFish(fish);
      }
      for (const fish of this.animFishes) {
        if (fish.loaded) this.placeAnimFish(fish);
      }
    }
    for (const fish of this.fishes) {
      if (!fish.loaded) continue;
      const dx = fish.centre.x - playerPosition.x;
      const dy = fish.centre.y - playerPosition.y;
      const dz = fish.centre.z - playerPosition.z;
      if (dx * dx + dy * dy + dz * dz > FISH_ACTIVATION_RADIUS_SQ) continue;
      // motionDt is 0 when motionScale is 0, which freezes angle and (via
      // this.clock) the bob, so positions stay put under reduced motion.
      fish.angle += fish.signedAngularSpeed * motionDt;
      this.placeFish(fish);
    }
    for (const fish of this.animFishes) {
      if (!fish.loaded) continue;
      const dx = fish.centre.x - playerPosition.x;
      const dy = fish.centre.y - playerPosition.y;
      const dz = fish.centre.z - playerPosition.z;
      if (dx * dx + dy * dy + dz * dz > FISH_ACTIVATION_RADIUS_SQ) continue;
      // Outside the activation radius the fish (and its mixer/clip) stay
      // frozen; placeAnimFish still ran on load/recentre so the last
      // position is valid. motionDt is 0 at motionScale 0, freezing both
      // the orbit angle and the swim clip.
      fish.angle += fish.signedAngularSpeed * motionDt;
      this.placeAnimFish(fish);
      fish.mixer?.update(motionDt);
    }
  }

  private async loadKenneyProps(): Promise<void> {
    const base = `${import.meta.env.BASE_URL}assets/props/kenney/`;
    await Promise.all(
      this.propPlans.map(async (plan) => {
        const { spec } = plan;
        let gltf: GLTF;
        try {
          // On-disk filenames carry a `nature-kit__` prefix; the unprefixed
          // packet name is tried as a fallback. Either way only one warning.
          gltf = await this.loadGltfWithFallback([
            `${base}nature-kit__${spec.name}.glb`,
            `${base}${spec.name}.glb`,
          ]);
        } catch {
          if (!this.glbDisposed) console.warn(`[pelagic-world] prop unavailable: ${spec.name}`);
          return;
        }
        if (this.glbDisposed) {
          this.disposeObjectResources(gltf.scene);
          return;
        }
        this.propPrototypes.push(gltf.scene);
        this.placePropClones(plan, gltf.scene);
      }),
    );
  }

  private placePropClones(plan: PropPlan, prototype: THREE.Object3D): void {
    const box = new THREE.Box3().setFromObject(prototype, true);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const longest = Math.max(size.x, size.y, size.z);
    if (!Number.isFinite(longest) || longest <= 0) return;
    for (const placement of plan.placements) {
      const scale = placement.target / longest;
      const holder = new THREE.Group();
      // clone() shares geometry/materials with the prototype by default.
      const inner = prototype.clone(true);
      if (plan.spec.kind === 'plant' || plan.spec.kind === 'rock') {
        // Kenney bush vertex colours render bright mint underwater; clone the
        // materials (dispose collects them from propsGroup) and multiply the
        // colour toward deep sea-green so they sit in the scene palette.
        // Rocks (#29) get the same cloned-material treatment with a mild
        // grey-teal multiplier instead.
        const tint = plan.spec.kind === 'plant'
          ? new THREE.Color(0.38, 0.72, 0.58)
          : new THREE.Color(0.72, 0.78, 0.75);
        inner.traverse((object) => {
          const mesh = object as THREE.Mesh;
          const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
          if (material && !Array.isArray(material) && 'color' in material) {
            const cloned = material.clone() as THREE.MeshStandardMaterial;
            cloned.color.multiply(tint);
            mesh.material = cloned;
          }
        });
      }
      // Centre x/z on the Box3 centre and rest the Box3 bottom on the holder
      // origin. Rocks are sunk 28% of their scaled height so flat river-rock
      // clusters nestle into the seabed instead of reading as paving slabs;
      // plants sit nearly on top (8%).
      inner.position.set(-center.x, -box.min.y, -center.z);
      holder.add(inner);
      holder.scale.setScalar(scale);
      holder.rotation.y = placement.yaw;
      const floorY = this.seabedAt(placement.x, placement.z);
      const sink = plan.spec.kind === 'rock' ? 0.28 : 0.08;
      holder.position.set(placement.x, floorY - sink * size.y * scale, placement.z);
      this.propsGroup.add(holder);
      if (plan.spec.kind === 'plant') {
        // Tracked for the #21 sway in update(); phase is a deterministic
        // function of the placement coords (no RNG, layouts stay stable).
        this.propSway.push({ holder, phase: placement.x * 0.13 + placement.z * 0.07 });
      }
    }
  }

  private async loadAmbientFish(): Promise<void> {
    const base = `${import.meta.env.BASE_URL}assets/fish-glb/`;
    await Promise.all(
      AMBIENT_FISH_SPECS.map(async (spec) => {
        let gltf: GLTF;
        try {
          gltf = await this.loadGltfWithFallback([`${base}${spec.slug}.glb`]);
        } catch {
          if (!this.glbDisposed) console.warn(`[pelagic-world] fish unavailable: ${spec.slug}`);
          return;
        }
        if (this.glbDisposed) {
          this.disposeObjectResources(gltf.scene);
          return;
        }
        this.fishPrototypes.push(gltf.scene);
        this.placeFishClones(spec, gltf.scene);
      }),
    );
  }

  private placeFishClones(spec: AmbientFishSpec, prototype: THREE.Object3D): void {
    const box = new THREE.Box3().setFromObject(prototype, true);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const longest = Math.max(size.x, size.y, size.z);
    if (!Number.isFinite(longest) || longest <= 0) return;
    const targetLength = clamp(spec.catalogSize, 0.8, 7);
    const scale = targetLength / longest;
    for (const fish of this.fishes) {
      if (fish.slug !== spec.slug || fish.loaded) continue;
      const inner = prototype.clone(true);
      // Wrap so the Box3 centre sits at the outer group's origin: yaw/roll
      // then pivot about the body centre. The wrapper carries the scale.
      inner.position.set(-center.x, -center.y, -center.z);
      const scaled = new THREE.Group();
      scaled.scale.setScalar(scale);
      scaled.add(inner);
      fish.group.add(scaled);
      fish.loaded = true;
      this.placeFish(fish);
    }
  }

  private async loadAmbientAnimFish(): Promise<void> {
    await Promise.all(
      ANIM_FISH_SPECS.map(async (spec) => {
        let gltf: GLTF;
        try {
          gltf = await this.loadGltfWithFallback([
            `${import.meta.env.BASE_URL}assets/fish-glb-anim/${spec.file}.glb`,
          ]);
        } catch {
          if (!this.glbDisposed) console.warn(`[pelagic-world] animated fish unavailable: ${spec.slug}`);
          return;
        }
        if (this.glbDisposed) {
          this.disposeObjectResources(gltf.scene);
          return;
        }
        this.animFishPrototypes.push(gltf.scene);
        this.placeAnimFishClones(spec, gltf);
      }),
    );
  }

  private placeAnimFishClones(spec: AnimFishSpec, gltf: GLTF): void {
    const prototype = gltf.scene;
    const box = new THREE.Box3().setFromObject(prototype, true);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const longest = Math.max(size.x, size.y, size.z);
    if (!Number.isFinite(longest) || longest <= 0) return;
    const scale = spec.length / longest;
    for (const fish of this.animFishes) {
      if (fish.slug !== spec.slug || fish.loaded) continue;
      // SkinnedMesh clones must rebind to the cloned bones.
      const clonedRoot = cloneSkinned(prototype);
      // Wrap so the Box3 centre sits at the outer group's origin: yaw/bob
      // then pivot about the body centre. The wrapper carries the scale.
      clonedRoot.position.set(-center.x, -center.y, -center.z);
      const scaled = new THREE.Group();
      scaled.scale.setScalar(scale);
      scaled.add(clonedRoot);
      fish.group.add(scaled);
      // If the GLB carries no clip the static clone still displays and the
      // mixer stays null.
      const clip = gltf.animations.find((animation) => animation.name === 'Swim') ?? gltf.animations[0];
      if (clip) {
        fish.mixer = new THREE.AnimationMixer(clonedRoot);
        fish.mixer.clipAction(clip).play();
      }
      fish.loaded = true;
      this.placeAnimFish(fish);
    }
  }

  private collectDisposableResources(
    root: THREE.Object3D,
    geometries: Set<THREE.BufferGeometry>,
    materials: Set<THREE.Material>,
  ): void {
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) geometries.add(mesh.geometry);
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(material)) {
        for (const item of material) materials.add(item);
      } else if (material) {
        materials.add(material);
      }
    });
  }

  private disposeObjectResources(root: THREE.Object3D): void {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.collectDisposableResources(root, geometries, materials);
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
  }

  private loadEnvironment(renderer?: THREE.WebGLRenderer): void {
    new EXRLoader()
      .loadAsync(`${import.meta.env.BASE_URL}assets/env/aristea_wreck_1k.exr`)
      .then((texture) => {
        if (this.envDisposed) {
          texture.dispose();
          return;
        }
        texture.mapping = THREE.EquirectangularReflectionMapping;
        if (renderer) {
          const pmrem = new THREE.PMREMGenerator(renderer);
          try {
            const renderTarget = pmrem.fromEquirectangular(texture);
            this.envRenderTarget = renderTarget;
            this.scene.environment = renderTarget.texture;
          } finally {
            // PMREMGenerator.dispose() does not dispose returned PMREMs (caller owns them).
            pmrem.dispose();
            texture.dispose();
          }
        } else {
          // No renderer handle in OceanWorld: assigning the equirect texture directly is
          // safe — the renderer lazily PMREM-converts it (WebGLCubeUVMaps.getPMREM) on
          // first render and disposes that conversion when this texture is disposed.
          this.envSourceTexture = texture;
          this.scene.environment = texture;
        }
        this.scene.environmentIntensity = 0.4;
      })
      .catch((e: unknown) => {
        console.warn('[pelagic-world] env HDRI unavailable', e);
      });
  }

  dispose(): void {
    this.envDisposed = true;
    // Checked by the GLB loaders: loads resolving after this point dispose
    // their resources immediately and are never added to the scene.
    this.glbDisposed = true;
    this.scene.remove(this.propsGroup, this.fishGroup);
    // Stop every animated-fish mixer before resource collection, including
    // clones whose group is no longer under fishGroup.
    for (const fish of this.animFishes) {
      fish.mixer?.stopAllAction();
      fish.mixer = null;
    }
    {
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      this.collectDisposableResources(this.propsGroup, geometries, materials);
      this.collectDisposableResources(this.fishGroup, geometries, materials);
      // Prototypes share resources with their clones; the Sets ensure each
      // unique geometry/material is disposed exactly once.
      for (const prototype of this.propPrototypes) {
        this.collectDisposableResources(prototype, geometries, materials);
      }
      for (const prototype of this.fishPrototypes) {
        this.collectDisposableResources(prototype, geometries, materials);
      }
      for (const prototype of this.animFishPrototypes) {
        this.collectDisposableResources(prototype, geometries, materials);
      }
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
    }
    this.propPrototypes.length = 0;
    this.fishPrototypes.length = 0;
    this.animFishPrototypes.length = 0;
    this.propPlans.length = 0;
    this.propSway.length = 0;
    this.fishes.length = 0;
    this.animFishes.length = 0;
    if (this.scene.environment) this.scene.environment = null;
    this.envRenderTarget?.dispose();
    this.envRenderTarget = null;
    this.envSourceTexture?.dispose();
    this.envSourceTexture = null;
    for (const chunk of this.chunks.values()) {
      this.scene.remove(chunk.group);
      this.disposeGroup(chunk.group, chunk.swayMaterials);
    }
    this.chunks.clear();
    for (const geometry of this.sharedGeometries) geometry.dispose();
    for (const material of this.sharedMaterials) material.dispose();
    this.sharedGeometries.length = 0;
    this.sharedMaterials.length = 0;
    this.swayMaterials.length = 0;
    this.shaftMaterials.length = 0;
    this.scene.clear();
  }
}
