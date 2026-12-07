// Partial localisation groundwork; dynamic strings elsewhere remain English
// (documented in UPGRADES.md).

export type Lang = 'en' | 'es';

const STRINGS: Record<string, Record<Lang, string>> = {
  'search.placeholder': { en: 'Search 199 creatures…', es: 'Buscar entre 199 criaturas…' },
  'play.button': { en: 'Slip into the water →', es: 'Entra al agua →' },
  'menu.settings': { en: 'Settings', es: 'Ajustes' },
  'menu.random': { en: 'Surprise me', es: 'Sorpréndeme' },
  'settings.title': { en: 'Settings', es: 'Ajustes' },
  'settings.master': { en: 'Master volume', es: 'Volumen principal' },
  'settings.music': { en: 'Music volume', es: 'Volumen de música' },
  'settings.effects': { en: 'Effects volume', es: 'Volumen de efectos' },
  'settings.quality': { en: 'Graphics quality', es: 'Calidad gráfica' },
  'settings.messages': { en: 'Messages', es: 'Mensajes' },
  'settings.hud': { en: 'HUD', es: 'HUD' },
  'settings.language': { en: 'Language', es: 'Idioma' },
  'pause.title': { en: 'A quiet moment', es: 'Un momento tranquilo' },
  'guide.title': { en: 'Field guide', es: 'Guía de campo' },
  'atlas.title': { en: 'World atlas', es: 'Atlas del mundo' },
  'journal.achievements': { en: 'Achievements', es: 'Logros' },
  'journal.kept': { en: 'Kept moments', es: 'Momentos guardados' },
  'onboarding.title': { en: 'Welcome to the tide', es: 'Bienvenido a la marea' },
  'onboarding.start': { en: 'Slip into the water', es: 'Entra al agua' },
  'sort.popular': { en: 'Most loved', es: 'Más queridos' },
  'sort.name': { en: 'Name A–Z', es: 'Nombre A–Z' },
  'sort.rarity': { en: 'Rarest first', es: 'Más raros primero' },
  'bio.any': { en: 'Any biology', es: 'Cualquier biología' },
};

export function translate(key: string, lang: Lang): string {
  return STRINGS[key]?.[lang] ?? STRINGS[key]?.en ?? key;
}

export function loadLangPref(): Lang {
  try {
    return localStorage.getItem('pelagic-lang') === 'es' ? 'es' : 'en';
  } catch {
    return 'en';
  }
}

export function saveLangPref(lang: Lang): void {
  try {
    localStorage.setItem('pelagic-lang', lang);
  } catch (error) {
    console.warn('[pelagic-save] failed to save language preference', error);
  }
}
