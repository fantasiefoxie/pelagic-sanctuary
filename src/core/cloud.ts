import { desktop } from './desktop';

export interface CloudSave {
  version: number;
  profileXp: number;
  discovered: string[];
  explored: string[];
  journal: unknown;
  achievements: string[];
  bodies: string[];
  volumes: { master: number; music: number; sfx: number };
  settings: Record<string, string>;
  profile?: { id: string; growth: number; growthLevel: number; xp: number };
  progress?: Array<{ id: string; growth: number; growthLevel: number; xp: number }>;
  photos?: Array<{ creature: string; data: string }>;
}

export const CLOUD_KEY = 'pelagic-save';

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function progressRecords(value: unknown): CloudSave['progress'] {
  if (!Array.isArray(value)) return undefined;
  const records = value.filter((item): item is NonNullable<CloudSave['progress']>[number] => Boolean(item)
    && typeof item === 'object'
    && typeof item.id === 'string'
    && typeof item.growth === 'number'
    && typeof item.growthLevel === 'number'
    && typeof item.xp === 'number');
  return records;
}

function photos(value: unknown): CloudSave['photos'] {
  if (!Array.isArray(value)) return undefined;
  return value.filter((item): item is NonNullable<CloudSave['photos']>[number] => Boolean(item)
    && typeof item === 'object'
    && typeof item.creature === 'string'
    && typeof item.data === 'string');
}

export function readCloudSave(): CloudSave | null {
  const raw = desktop()?.getCloudSync(CLOUD_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CloudSave>;
    if (parsed.version !== 1) return null;
    const numbers = parsed.volumes;
    return {
      version: 1,
      profileXp: typeof parsed.profileXp === 'number' && Number.isFinite(parsed.profileXp) ? parsed.profileXp : 0,
      discovered: strings(parsed.discovered),
      explored: strings(parsed.explored),
      journal: parsed.journal ?? null,
      achievements: strings(parsed.achievements),
      bodies: strings(parsed.bodies),
      volumes: {
        master: typeof numbers?.master === 'number' ? numbers.master : 1,
        music: typeof numbers?.music === 'number' ? numbers.music : 1,
        sfx: typeof numbers?.sfx === 'number' ? numbers.sfx : 1,
      },
      settings: parsed.settings && typeof parsed.settings === 'object' ? parsed.settings as Record<string, string> : {},
      profile: parsed.profile,
      progress: progressRecords(parsed.progress),
      photos: photos(parsed.photos),
    };
  } catch {
    return null;
  }
}

export function writeCloudSave(save: Omit<CloudSave, 'version'>): void {
  const bridge = desktop();
  if (!bridge) return;
  void bridge.setCloud(CLOUD_KEY, JSON.stringify({ ...save, version: 1 })).catch(() => undefined);
}
