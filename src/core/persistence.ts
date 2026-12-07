import { openDB, type DBSchema } from 'idb';
import { ProfileSchema, ProgressSchema } from './validation';

export interface StoredProgress {
  id: string;
  growth: number;
  growthLevel: number;
  xp: number;
  updated: number;
}

export interface StoredProfile {
  id: string;
  xp: number;
  updated: number;
}

interface StoredPhoto {
  id?: number;
  creature: string;
  data: string;
  created: number;
}

interface PelagicDB extends DBSchema {
  progress: { key: string; value: StoredProgress };
  profile: { key: string; value: StoredProfile };
  photos: { key: number; value: StoredPhoto };
}

/** Maximum photos retained locally; oldest (smallest auto-increment keys) are evicted beyond this. */
export const PHOTO_CAP = 24;

const database = openDB<PelagicDB>('pelagic-sanctuary', 2, {
  upgrade(db) {
    if (!db.objectStoreNames.contains('progress')) db.createObjectStore('progress', { keyPath: 'id' });
    if (!db.objectStoreNames.contains('profile')) db.createObjectStore('profile', { keyPath: 'id' });
    if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos', { keyPath: 'id', autoIncrement: true });
  },
});

export function loadMutedPref(): boolean {
  try {
    return localStorage.getItem('pelagic-muted') === '1';
  } catch (error) {
    console.warn('[pelagic-save] failed to load mute preference', error);
    return false;
  }
}

export function saveMutedPref(muted: boolean): void {
  try {
    localStorage.setItem('pelagic-muted', muted ? '1' : '0');
  } catch (error) {
    console.warn('[pelagic-save] failed to save mute preference', error);
  }
}

export async function saveProgress(id: string, growth: number, growthLevel: number, xp: number): Promise<void> {
  const db = await database;
  await db.put('progress', { id, growth, growthLevel, xp, updated: Date.now() });
}

export async function loadProgress(id: string): Promise<StoredProgress | undefined> {
  const db = await database;
  const raw = await db.get('progress', id);
  if (!raw) return undefined;
  const parsed = ProgressSchema.safeParse(raw);
  if (!parsed.success) return undefined;
  return { ...parsed.data, xp: Math.max(0, parsed.data.xp) };
}

export async function listProgress(): Promise<StoredProgress[]> {
  const db = await database;
  const all = await db.getAll('progress');
  return all.map((raw) => {
    const parsed = ProgressSchema.safeParse(raw);
    return parsed.success ? parsed.data : { id: 'unknown', growth: 0, growthLevel: 0, xp: 0, updated: 0 };
  });
}

export async function saveProfile(xp: number): Promise<void> {
  const db = await database;
  await db.put('profile', { id: 'main', xp, updated: Date.now() });
}

export async function loadProfile(): Promise<StoredProfile> {
  const db = await database;
  const raw = await db.get('profile', 'main');
  const parsed = ProfileSchema.safeParse(raw ?? { id: 'main', xp: 0, updated: Date.now() });
  return parsed.success ? { ...parsed.data, xp: Math.max(0, parsed.data.xp) } : { id: 'main', xp: 0, updated: Date.now() };
}

export async function savePhoto(creature: string, data: string): Promise<void> {
  const db = await database;
  await db.add('photos', { creature, data, created: Date.now() });
  try {
    const keys = await db.getAllKeys('photos');
    if (keys.length > PHOTO_CAP) {
      const excess = keys.length - PHOTO_CAP;
      // The photos store uses auto-increment keys (see upgrade above), so the
      // smallest keys are the oldest photos. Sort defensively rather than
      // relying solely on getAllKeys' return order.
      const oldest = [...keys].sort((a, b) => a - b).slice(0, excess);
      await Promise.all(oldest.map((key) => db.delete('photos', key)));
    }
  } catch (error) {
    // Eviction must never break gameplay after a successful save.
    console.warn('[pelagic-save] failed to evict oldest photos beyond PHOTO_CAP', error);
  }
}

export async function listPhotos(limit = 9): Promise<StoredPhoto[]> {
  const db = await database;
  const all = await db.getAll('photos');
  return all.sort((a, b) => b.created - a.created).slice(0, limit);
}

export async function deletePhoto(id: number): Promise<void> {
  const db = await database;
  await db.delete('photos', id);
}

export interface OffspringRecord {
  name: string;
  defId: string;
  bornAt: number;
  bonds: number;
}

export function loadOffspring(): OffspringRecord | null {
  let raw: string | null;
  try {
    raw = localStorage.getItem('pelagic-offspring');
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed) ||
      typeof (parsed as Record<string, unknown>).name !== 'string' ||
      ((parsed as Record<string, unknown>).name as string).trim() === '' ||
      typeof (parsed as Record<string, unknown>).defId !== 'string' ||
      (parsed as Record<string, unknown>).defId === '' ||
      typeof (parsed as Record<string, unknown>).bornAt !== 'number' ||
      !Number.isFinite((parsed as Record<string, unknown>).bornAt as number) ||
      typeof (parsed as Record<string, unknown>).bonds !== 'number' ||
      !Number.isFinite((parsed as Record<string, unknown>).bonds as number)
    ) {
      throw new Error('invalid offspring record shape');
    }
    const record = parsed as Record<string, unknown>;
    return {
      name: record.name as string,
      defId: record.defId as string,
      bornAt: record.bornAt as number,
      bonds: record.bonds as number,
    };
  } catch (error) {
    console.warn('[pelagic-save] failed to load offspring record', error);
    return null;
  }
}

export function saveOffspring(record: OffspringRecord): void {
  try {
    localStorage.setItem('pelagic-offspring', JSON.stringify(record));
  } catch (error) {
    console.warn('[pelagic-save] failed to save offspring record', error);
  }
}

export function clearOffspring(): void {
  try {
    localStorage.removeItem('pelagic-offspring');
  } catch (error) {
    console.warn('[pelagic-save] failed to clear offspring record', error);
  }
}
