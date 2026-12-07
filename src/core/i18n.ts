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
  'pause.resume': { en: 'Keep swimming', es: 'Seguir nadando' },
  'pause.guide': { en: 'Field guide', es: 'Guía de campo' },
  'pause.atlas': { en: 'World atlas', es: 'Atlas del mundo' },
  'pause.tide': { en: 'New tide', es: 'Nueva marea' },
  'pause.settings': { en: 'Settings', es: 'Ajustes' },
  'pause.creature': { en: 'Change creature', es: 'Cambiar criatura' },
  'guide.back': { en: 'Back to the water', es: 'Volver al agua' },
  'guide.lede': { en: 'Every creature you meet is kept here. The sea remembers.', es: 'Cada criatura que conoces queda guardada aquí. El mar lo recuerda.' },
  'atlas.back': { en: 'Back to the water', es: 'Volver al agua' },
  'atlas.lede': { en: 'Every stretch of ocean you have visited is charted here. The sea keeps its own map.', es: 'Cada rincón del océano que has visitado queda cartografiado aquí. El mar guarda su propio mapa.' },
  'atlas.reef': { en: 'Warm, shallow, bright', es: 'Cálido, poco profundo, luminoso' },
  'atlas.open': { en: 'Blue water and wanderers', es: 'Aguas azules y viajeros' },
  'atlas.deep': { en: 'Trench and twilight', es: 'Fosa y penumbra' },
  'atlas.polar': { en: 'Ice and cold currents', es: 'Hielo y corrientes frías' },
  'ctx.title': { en: 'The sea went quiet', es: 'El mar enmudeció' },
  'ctx.lede': { en: 'Your graphics context was lost, so the water cannot be drawn right now. Your progress is saved.', es: 'Tu contexto gráfico se perdió, así que el agua no puede dibujarse ahora mismo. Tu progreso está guardado.' },
  'ctx.reload': { en: 'Reload the sanctuary', es: 'Recargar el santuario' },
  'ending.title': { en: 'The sanctuary is charted', es: 'El santuario está cartografiado' },
  'ending.lede': { en: 'Four waters visited, fifty neighbours met. The sea is yours to wander — thank you for being small in it.', es: 'Cuatro aguas visitadas, cincuenta vecinos conocidos. El mar es tuyo para vagar: gracias por ser pequeño en él.' },
  'ending.close': { en: 'Keep swimming', es: 'Seguir nadando' },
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
