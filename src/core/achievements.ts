import type { AchievementDef, AchievementView } from '../data/types';
import { desktop } from './desktop';
import { StringArraySchema } from './validation';

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-tide', name: 'First Tide', description: 'Slip into the water for the first time.', glyph: '≈' },
  { id: 'first-discovery', name: 'New Acquaintance', description: 'Meet your first sea creature.', glyph: '✦' },
  { id: 'first-meal', name: 'A Good Graze', description: 'Find something your diet allows.', glyph: '◌' },
  { id: 'first-bond', name: 'Kindred Spirits', description: 'Welcome a young one into the sanctuary.', glyph: '♡' },
  { id: 'fifty-meals', name: 'Endless Appetite', description: 'Eat fifty times in one sanctuary.', glyph: '⋮' },
  { id: 'ten-bonds', name: 'Sanctuary Keeper', description: 'Welcome ten young ones.', glyph: '❋' },
  { id: 'reef-regular', name: 'Reef Regular', description: 'Discover ten reef creatures.', glyph: '✿' },
  { id: 'blue-wanderer', name: 'Blue Wanderer', description: 'Discover ten creatures of the open sea.', glyph: '➤' },
  { id: 'cold-comfort', name: 'Cold Comfort', description: 'Discover five polar creatures.', glyph: '❄' },
  { id: 'deep-sighted', name: 'Into the Blue', description: 'Swim deeper than 150 metres.', glyph: '◉' },
  { id: 'photographer', name: 'Keeper of Moments', description: 'Keep ten photographs.', glyph: '▣' },
  { id: 'fine-shot', name: 'Perfect Frame', description: 'Photograph a creature close and ahead of you.', glyph: '◎' },
  { id: 'growing-up', name: 'Growing Up', description: 'Reach growth level five.', glyph: '↑' },
  { id: 'seasoned-swimmer', name: 'Seasoned Swimmer', description: 'Reach mastery rank three with one species.', glyph: '★' },
  { id: 'tide-keeper', name: 'Tide Keeper', description: 'Reach sanctuary tier three.', glyph: '☾' },
  { id: 'many-gifts', name: 'Many Gifts', description: 'Witness ten biological adaptations.', glyph: '⚡' },
  { id: 'rare-visitor', name: 'Rare Visitor', description: 'Discover a rare or legendary creature.', glyph: '✧' },
  { id: 'many-forms', name: 'Many Forms', description: 'Swim as ten different body plans.', glyph: '◈' },
  { id: 'thousand-wonders', name: 'A Thousand Small Wonders', description: 'Earn 1,000 sanctuary XP.', glyph: '∞' },
  { id: 'whole-sea', name: 'The Whole Sea', description: 'Complete the field guide.', glyph: '✺' },
  { id: 'daily-tide', name: 'Daily Tide', description: 'Complete a daily tide challenge.', glyph: '☀' },
  { id: 'sanctuary-heart', name: 'Heart of the Sanctuary', description: 'Chart all four waters and meet fifty species.', glyph: '❤' },
];

const KEY = 'pelagic-achievements';

export class Achievements {
  private unlocked = new Set<string>();

  constructor(private onChange?: (achievement: AchievementDef) => void) {}

  async load(): Promise<void> {
    let raw: string | null = null;
    const bridge = desktop();
    if (bridge) raw = await bridge.getCloud(KEY).catch((error) => {
      console.warn('[pelagic-save] failed to load achievements from cloud', error);
      return null;
    });
    if (!raw) {
      try {
        raw = localStorage.getItem(KEY);
      } catch (error) {
        console.warn('[pelagic-save] failed to read achievements from localStorage', error);
      }
    }
    if (!raw) return;
    try {
      const ids = StringArraySchema.parse(JSON.parse(raw));
      for (const id of ids) if (ACHIEVEMENTS.some((achievement) => achievement.id === id)) this.unlocked.add(id);
    } catch (error) {
      console.warn('[pelagic-save] failed to parse stored achievements; ignoring them', error);
    }
  }

  has(id: string): boolean {
    return this.unlocked.has(id);
  }

  list(): AchievementView[] {
    return ACHIEVEMENTS.map((achievement) => ({ ...achievement, unlocked: this.unlocked.has(achievement.id) }));
  }

  async unlock(id: string): Promise<boolean> {
    const achievement = ACHIEVEMENTS.find((item) => item.id === id);
    if (!achievement || this.unlocked.has(id)) return false;
    this.unlocked.add(id);
    const raw = JSON.stringify([...this.unlocked]);
    try {
      localStorage.setItem(KEY, raw);
    } catch (error) {
      console.warn('[pelagic-save] failed to persist achievements to localStorage', error);
    }
    const bridge = desktop();
    bridge?.setAchievement(id);
    if (bridge) void bridge.setCloud(KEY, raw).catch((error) => {
      console.warn('[pelagic-save] failed to sync achievements to cloud', error);
      return undefined;
    });
    this.onChange?.(achievement);
    return true;
  }
}
