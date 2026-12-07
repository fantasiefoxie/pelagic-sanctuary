import * as THREE from 'three';
import type { CreatureDef } from '../data/types';
import { buildCreature } from './creature';

export interface SpriteIssue {
  id: string;
  name: string;
  body: string;
  issue: string;
}

function finiteVector(vector: THREE.Vector3): boolean {
  return Number.isFinite(vector.x) && Number.isFinite(vector.y) && Number.isFinite(vector.z);
}

export function auditSprites(defs: CreatureDef[]): SpriteIssue[] {
  const issues: SpriteIssue[] = [];
  for (const def of defs) {
    const rig = buildCreature(def);
    try {
      rig.setScale(2);
      if (Math.abs(rig.root.scale.x - 2) > 0.001) {
        issues.push({ id: def.id, name: def.name, body: def.body, issue: `root scale ${rig.root.scale.x}, expected 2` });
      }
      for (const time of [0, 0.3, 0.8, 1.4]) {
        for (const speed of [0, 0.5, 1]) {
          rig.update(time, 0.016, speed, 0.3);
          rig.root.updateMatrixWorld(true);
          if (!finiteVector(rig.root.position) || !finiteVector(rig.root.scale) || !finiteVector(rig.visual.scale)) {
            issues.push({ id: def.id, name: def.name, body: def.body, issue: `non-finite transform at t=${time}, speed=${speed}` });
            break;
          }
          if (Math.max(rig.visual.scale.x, rig.visual.scale.y, rig.visual.scale.z) > 1.7) {
            issues.push({ id: def.id, name: def.name, body: def.body, issue: `visual scale ${rig.visual.scale.x.toFixed(2)} suggests double scaling` });
            break;
          }
          let meshCount = 0;
          rig.root.traverse((object) => {
            meshCount += 1;
            if (!finiteVector(object.position) || !finiteVector(object.scale)) {
              issues.push({ id: def.id, name: def.name, body: def.body, issue: `non-finite part transform at t=${time}` });
            }
          });
          if (meshCount < 3) {
            issues.push({ id: def.id, name: def.name, body: def.body, issue: `only ${meshCount} renderable parts` });
          }
        }
      }
      rig.setGlow(1.5);
      rig.setTransparency(1);
      rig.setAlert(1);
      rig.update(2, 0.016, 1, 0);
      rig.root.updateMatrixWorld(true);
      if (!finiteVector(rig.root.position) || !finiteVector(rig.visual.scale)) {
        issues.push({ id: def.id, name: def.name, body: def.body, issue: 'non-finite transform after glow/alert at speed=1' });
      } else if (Math.max(rig.visual.scale.x, rig.visual.scale.y, rig.visual.scale.z) > 1.7) {
        issues.push({ id: def.id, name: def.name, body: def.body, issue: `visual scale ${Math.max(rig.visual.scale.x, rig.visual.scale.y, rig.visual.scale.z).toFixed(2)} at speed=1 suggests double scaling` });
      }
    } catch (error) {
      issues.push({ id: def.id, name: def.name, body: def.body, issue: `threw: ${String(error).slice(0, 80)}` });
    } finally {
      rig.dispose();
    }
  }
  return issues;
}
