import { note } from '@liminal-hq/undertone';
import type { Zone } from '../data/types';

const CALLS: Record<Zone, string> = {
  reef: 'c5 e5 g5',
  open: 'g4 d5 a4',
  deep: 'a3 e4 c4',
  polar: 'd5 a5 f5',
};

let unlocked = false;
let motifsMuted = false;
let motifVolume = 1;

export function setMotifsMuted(muted: boolean): void {
  motifsMuted = muted;
}

export function setMotifsVolume(level: number): void {
  motifVolume = Math.max(0, Math.min(1, level));
}

export function unlockMotifs(zone: Zone): void {
  if (unlocked || motifsMuted) return;
  unlocked = true;
  try {
    note('c4').sound('sine').gain(0.0001).attack(0.01).decay(0.02).play();
    playMotif(zone, 'tide');
  } catch {
    unlocked = false;
  }
}

export function playMotif(zone: Zone, kind: 'discover' | 'bond' | 'tide'): void {
  if (!unlocked || motifsMuted) return;
  const sequence = kind === 'bond' ? `${CALLS[zone]} c6` : kind === 'tide' ? CALLS[zone].split(' ').slice(0, 2).join(' ') : CALLS[zone];
  try {
    note(sequence)
      .sound(zone === 'polar' ? 'triangle' : 'sine')
      .attack(0.02)
      .decay(kind === 'discover' ? 0.7 : 0.45)
      .gain((kind === 'discover' ? 0.13 : 0.09) * motifVolume)
      .lpf(zone === 'deep' ? 1400 : 4200)
      .play();
  } catch {
    void 0;
  }
}
