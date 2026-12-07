import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  HueSaturationEffect,
  RenderPass,
  VignetteEffect,
} from 'postprocessing';
import type { Zone } from '../data/types';

export class PostFx {
  private composer: EffectComposer;
  private bloom: BloomEffect;
  private hue: HueSaturationEffect;

  constructor(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    this.composer = new EffectComposer(renderer, { multisampling: 0 });
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new BloomEffect({ intensity: 0.42, luminanceThreshold: 0.62, luminanceSmoothing: 0.22, mipmapBlur: true, levels: 6 });
    this.hue = new HueSaturationEffect({ hue: 0, saturation: 0.08 });
    const vignette = new VignetteEffect({ offset: 0.34, darkness: 0.42 });
    this.composer.addPass(new EffectPass(camera, this.bloom, this.hue, vignette));
  }

  setMood(zone: Zone, night: number, glow: number): void {
    const hues: Record<Zone, number> = { reef: 0.015, open: -0.01, deep: -0.055, polar: 0.04 };
    const saturations: Record<Zone, number> = { reef: 0.12, open: 0.04, deep: -0.06, polar: -0.02 };
    this.hue.hue = hues[zone];
    this.hue.saturation = saturations[zone] - night * 0.08 + glow * 0.04;
    this.bloom.intensity = 0.32 + glow * 0.55 + night * 0.18;
  }

  setSize(width: number, height: number): void {
    this.composer.setSize(width, height);
  }

  render(dt: number): void {
    this.composer.render(dt);
  }

  dispose(): void {
    this.composer.dispose();
  }
}
