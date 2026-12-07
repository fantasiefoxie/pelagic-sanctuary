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

/** Upper bound for the serialized cloud payload; oversized saves are retried reduced. */
const CLOUD_PAYLOAD_LIMIT_BYTES = 4 * 1024 * 1024;
/** Photos kept in the reduced retry payload. Callers pass photos newest-first (see listPhotos). */
const CLOUD_RETRY_PHOTO_COUNT = 3;

const encoder = new TextEncoder();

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
    if (parsed.version !== 1) {
      console.warn(`[pelagic-save] unsupported cloud save version ${parsed.version} ignored`);
      return null;
    }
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
  } catch (error) {
    console.warn('[pelagic-save] failed to parse cloud save', error);
    return null;
  }
}

export function writeCloudSave(save: Omit<CloudSave, 'version'>): void {
  const bridge = desktop();
  if (!bridge) return;
  try {
    let payload = JSON.stringify({ ...save, version: 1 });
    let bytes = encoder.encode(payload).length;
    if (bytes > CLOUD_PAYLOAD_LIMIT_BYTES) {
      console.warn(
        `[pelagic-save] cloud save payload is ${bytes} bytes (limit ${CLOUD_PAYLOAD_LIMIT_BYTES}); retrying with latest ${CLOUD_RETRY_PHOTO_COUNT} photos`,
      );
      payload = JSON.stringify({ ...save, version: 1, photos: save.photos?.slice(0, CLOUD_RETRY_PHOTO_COUNT) });
      bytes = encoder.encode(payload).length;
      if (bytes > CLOUD_PAYLOAD_LIMIT_BYTES) {
        console.warn(
          `[pelagic-save] cloud save payload is still ${bytes} bytes (limit ${CLOUD_PAYLOAD_LIMIT_BYTES}); retrying with photos stripped`,
        );
        payload = JSON.stringify({ ...save, version: 1, photos: [] });
        bytes = encoder.encode(payload).length;
        if (bytes > CLOUD_PAYLOAD_LIMIT_BYTES) {
          console.warn(
            `[pelagic-save] cloud save payload is ${bytes} bytes even with photos stripped (limit ${CLOUD_PAYLOAD_LIMIT_BYTES}); sending stripped payload anyway`,
          );
        }
      }
    }
    void bridge.setCloud(CLOUD_KEY, payload)
      .then((ok) => {
        if (!ok) console.warn('[pelagic-save] desktop bridge reported failure writing cloud save (setCloud returned false)');
      })
      .catch((error) => {
        console.warn('[pelagic-save] failed to write cloud save', error);
      });
  } catch (error) {
    console.warn('[pelagic-save] failed to serialize cloud save', error);
  }
}
