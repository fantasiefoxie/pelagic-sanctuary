import * as THREE from 'three';
import { Vector4 as QuarkVector4 } from 'quarks.core';
import {
  BatchedRenderer,
  ConstantColor,
  ConstantValue,
  IntervalValue,
  ParticleSystem,
  PointEmitter,
  RenderMode,
} from 'three.quarks';

export type EffectKind = 'bubbles' | 'glow' | 'ink' | 'shock' | 'sonar' | 'bloom';

const PALETTE: Record<EffectKind, [number, number, number]> = {
  bubbles: [0.72, 0.95, 0.98],
  glow: [0.55, 1, 0.82],
  ink: [0.12, 0.2, 0.3],
  shock: [0.55, 0.82, 1],
  sonar: [0.75, 1, 0.92],
  bloom: [0.7, 1, 0.78],
};

export class OceanEffects {
  private batch = new BatchedRenderer();
  private systems = new Map<EffectKind, ParticleSystem>();
  private lastBurst = new Map<EffectKind, number>();
  burstCount = 0;
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    scene.add(this.batch);
    for (const kind of Object.keys(PALETTE) as EffectKind[]) this.systems.set(kind, this.makeSystem(kind));
  }

  private makeSystem(kind: EffectKind): ParticleSystem {
    const [r, g, b] = PALETTE[kind];
    const material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: kind === 'ink' ? 0.7 : 0.85,
      depthWrite: false,
      blending: kind === 'ink' ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    const system = new ParticleSystem({
      duration: kind === 'bubbles' ? 1.4 : 0.8,
      looping: false,
      autoDestroy: false,
      startLife: new IntervalValue(0.55, kind === 'bubbles' ? 1.8 : 1.2),
      startSpeed: new IntervalValue(kind === 'ink' ? 0.4 : 1.4, kind === 'sonar' ? 8 : 3.6),
      startSize: new IntervalValue(kind === 'sonar' ? 0.1 : 0.16, kind === 'ink' ? 0.8 : 0.46),
      startColor: new ConstantColor(new QuarkVector4(r, g, b, 1)),
      emissionOverTime: new ConstantValue(kind === 'ink' ? 18 : 28),
      shape: new PointEmitter(),
      renderMode: RenderMode.BillBoard,
      material,
    });
    this.batch.addSystem(system);
    this.scene.add(system.emitter);
    return system;
  }

  burst(kind: EffectKind, position: THREE.Vector3, scale = 1): void {
    const system = this.systems.get(kind);
    if (!system) return;
    const now = performance.now();
    if (now - (this.lastBurst.get(kind) ?? -Infinity) < 60) return;
    this.lastBurst.set(kind, now);
    this.burstCount += 1;
    system.emitter.position.copy(position);
    system.emitter.scale.setScalar(scale);
    system.restart();
  }

  update(dt: number): void {
    this.batch.update(dt);
  }

  dispose(): void {
    for (const system of this.systems.values()) {
      this.scene.remove(system.emitter);
      system.dispose();
    }
    this.systems.clear();
    this.scene.remove(this.batch);
  }
}
