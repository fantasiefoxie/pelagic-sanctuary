import type { WebGLRenderer } from 'three';
import { PerformanceMonitor } from '@zkmake/three-meter';
import { createQualityController, type QualityController } from '@zkmake/three-quality';

export class Telemetry {
  readonly monitor: PerformanceMonitor;
  readonly quality: QualityController;
  private hud: { dispose: () => void } | null = null;

  constructor(renderer: WebGLRenderer, debugPerf: boolean) {
    this.monitor = new PerformanceMonitor({ renderer, trackGPU: true });
    this.quality = createQualityController({ levels: 4, targetFps: 55, warmupMs: 1800, windowMs: 900 });
    if (debugPerf) {
      void import('@zkmake/three-meter/ui').then(({ mountPerfHud }) => {
        this.hud = mountPerfHud(this.monitor);
      }).catch(() => undefined);
    }
  }

  begin(): void {
    this.monitor.begin();
  }

  end(frameMs: number): number | null {
    const level = this.quality.add(frameMs);
    this.monitor.end();
    return level;
  }

  dispose(): void {
    this.hud?.dispose();
    this.hud = null;
    this.monitor.dispose();
  }
}
