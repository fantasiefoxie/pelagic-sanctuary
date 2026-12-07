import { KeyMapSchema } from './validation';

export type GameAction = 'boost' | 'eat' | 'ability' | 'bond' | 'calm' | 'photo' | 'guide' | 'pause';

export type KeyMap = Record<GameAction, string[]>;

const defaults: KeyMap = {
  boost: ['ShiftLeft', 'ShiftRight'],
  eat: ['KeyE'],
  ability: ['KeyQ'],
  bond: ['KeyR'],
  calm: ['KeyT'],
  photo: ['KeyF'],
  guide: ['KeyM'],
  pause: ['KeyP'],
};

export const actionLabels: Record<GameAction, string> = {
  boost: 'Burst swim',
  eat: 'Eat',
  ability: 'Species gift',
  bond: 'Bond with kin',
  calm: 'Calm waters',
  photo: 'Photograph',
  guide: 'Field guide',
  pause: 'Pause',
};

let keymap: KeyMap = { ...defaults };

try {
  const saved = localStorage.getItem('pelagic-keys');
  if (saved) {
    const parsed = KeyMapSchema.safeParse(JSON.parse(saved));
    if (parsed.success) {
      for (const key of Object.keys(defaults) as GameAction[]) {
        const value = parsed.data[key];
        if (value && value.length > 0) keymap[key] = value;
      }
    }
  }
} catch {
  void 0;
}

export function getKeyMap(): KeyMap {
  return keymap;
}

export function isBound(action: GameAction, code: string): boolean {
  return keymap[action].includes(code);
}

export function bindKey(action: GameAction, code: string): void {
  keymap[action] = [code];
  try {
    localStorage.setItem('pelagic-keys', JSON.stringify(keymap));
  } catch {
    void 0;
  }
}

export function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Arrow')) return `↑↓←→`.charAt(['Up', 'Down', 'Left', 'Right'].indexOf(code.slice(5))) || code;
  if (code === 'Space') return 'Space';
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift';
  if (code === 'Escape') return 'Esc';
  return code;
}
