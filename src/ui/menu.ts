import rough from 'roughjs';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import type { AchievementView, Catalog, CreatureDef, Movement, Zone } from '../data/types';
import { Rng, hashString } from '../core/rng';
import { clamp01 } from '../util/math';
import { BIOLOGY } from '../game/biology';
import pixelSprites from '../data/pixel-sprites.json';
import VanillaTilt from 'vanilla-tilt';
import { StringArraySchema } from '../core/validation';

interface Elements {
  menu: HTMLElement;
  boot: HTMLElement;
  grid: HTMLElement;
  search: HTMLInputElement;
  sort: HTMLSelectElement;
  bioFilter: HTMLSelectElement;
  artBtn: HTMLButtonElement;
  pixelPortrait: HTMLImageElement;
  thumbPortrait: HTMLImageElement;
  count: HTMLElement;
  name: HTMLElement;
  sci: HTMLElement;
  blurb: HTMLElement;
  stats: HTMLElement;
  traits: HTMLElement;
  bio: HTMLElement;
  play: HTMLButtonElement;
  random: HTMLButtonElement;
  guide: HTMLElement;
  guideList: HTMLElement;
  journalStats: HTMLElement;
  photoAlbum: HTMLElement;
  guideClose: HTMLButtonElement;
  guideOpen: HTMLButtonElement;
  pause: HTMLElement;
  pauseTip: HTMLElement;
  resume: HTMLButtonElement;
  menuBtn: HTMLButtonElement;
  toast: HTMLElement;
  portrait: HTMLCanvasElement;
  achievementGrid: HTMLElement;
  zone: HTMLElement;
  rarity: HTMLElement;
  mark: HTMLElement;
  chips: HTMLButtonElement[];
  searchClear?: HTMLButtonElement | null;
  continueBtn?: HTMLButtonElement | null;
  dailyBtn?: HTMLButtonElement | null;
}

// Catalog scientific-name slug -> HF thumb slug, only for true same-species
// synonyms (verified against the HF dataset metadata common names): the
// catalog's Ostracion cubicus is the accepted Ostracion cubicum. Near-miss
// genus relatives (e.g. Chaetodon lunula vs auriga) are deliberately NOT
// mapped — showing a different species' photo under a scientific name would
// mislabel the field guide.
const FISH_THUMB_ALIASES: Record<string, string> = {
  ostracion_cubicus: 'ostracion_cubicum',
};

function fishThumbSlug(scientific: string): string {
  const slug = scientific.toLowerCase().replace(/ /g, '_').replace(/[^a-z0-9_]/g, '');
  return FISH_THUMB_ALIASES[slug] ?? slug;
}

function fishThumbUrl(slug: string): string {
  return `${import.meta.env.BASE_URL}assets/fish-thumbs/${slug}.webp`;
}

function drawCardArt(canvas: HTMLCanvasElement, def: CreatureDef): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const gradient = ctx.createLinearGradient(0, 0, w, h);
  gradient.addColorStop(0, def.colors[2]);
  gradient.addColorStop(0.58, def.colors[0]);
  gradient.addColorStop(1, '#062b38');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);

  ctx.globalAlpha = 0.18;
  ctx.strokeStyle = '#d9f4ee';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.arc(w * 0.72, h * 0.3, 12 + i * 11, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#e9fbef';
  for (let i = 0; i < 6; i += 1) {
    ctx.beginPath();
    ctx.arc((i * 37) % w, h - ((i * 23) % h), 1.5 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const body = def.body;
  const x = w * 0.5;
  const y = h * 0.54;
  const s = Math.min(w, h) * 0.4;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = def.colors[1];
  ctx.strokeStyle = 'rgba(8,36,46,0.6)';
  ctx.lineWidth = 2;

  if (body === 'jelly' || body === 'squid' || body === 'octopus' || body === 'anemone') {
    ctx.beginPath();
    ctx.moveTo(-s, s * 0.1);
    ctx.quadraticCurveTo(-s, -s, 0, -s);
    ctx.quadraticCurveTo(s, -s, s, s * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = def.colors[1];
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 6; i += 1) {
      const tx = -s * 0.7 + (i * s) / 2.6;
      ctx.beginPath();
      ctx.moveTo(tx, s * 0.1);
      ctx.quadraticCurveTo(tx + (i % 2 ? 6 : -6), s * 0.7, tx, s * 1.25);
      ctx.stroke();
    }
  } else if (body === 'ray' || body === 'starfish') {
    ctx.beginPath();
    ctx.moveTo(-s * 1.25, 0);
    ctx.quadraticCurveTo(0, -s * 0.9, s * 1.25, 0);
    ctx.quadraticCurveTo(0, s * 0.9, -s * 1.25, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (body === 'ray') {
      ctx.strokeStyle = def.colors[2];
      ctx.beginPath();
      ctx.moveTo(0, s * 0.3);
      ctx.lineTo(s * 0.1, s * 1.3);
      ctx.stroke();
    }
  } else if (body === 'crab' || body === 'shrimp' || body === 'isopod') {
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.85, s * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = def.colors[2];
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i += 1) {
      const lx = -s * 0.6 + i * s * 0.4;
      ctx.beginPath();
      ctx.moveTo(lx, s * 0.35);
      ctx.lineTo(lx - s * 0.2, s * 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = def.colors[2];
    ctx.beginPath();
    ctx.arc(-s * 0.8, -s * 0.35, s * 0.24, 0, Math.PI * 2);
    ctx.arc(s * 0.8, -s * 0.35, s * 0.24, 0, Math.PI * 2);
    ctx.fill();
  } else if (body === 'urchin' || body === 'clam') {
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.8, s * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = def.colors[2];
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * s * 0.7, Math.sin(a) * s * 0.65);
      ctx.lineTo(Math.cos(a) * s * 1.25, Math.sin(a) * s * 1.15);
      ctx.stroke();
    }
  } else {
    const big = body === 'whale' || body === 'dolphin' || body === 'seal' || body === 'penguin';
    ctx.beginPath();
    ctx.ellipse(0, 0, s * (big ? 1.15 : 0.95), s * (big ? 0.5 : 0.42), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = def.colors[2];
    ctx.beginPath();
    ctx.moveTo(-s * 0.9, 0);
    ctx.lineTo(-s * 1.5, -s * 0.5);
    ctx.lineTo(-s * 1.35, 0);
    ctx.lineTo(-s * 1.5, s * 0.5);
    ctx.closePath();
    ctx.fill();
    if (body === 'shark' || body === 'dolphin') {
      ctx.beginPath();
      ctx.moveTo(-s * 0.1, -s * 0.4);
      ctx.lineTo(s * 0.15, -s * 1.05);
      ctx.lineTo(s * 0.45, -s * 0.35);
      ctx.closePath();
      ctx.fill();
    }
    if (body === 'turtle') {
      ctx.strokeStyle = def.colors[2];
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.6, s * 0.4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#f7f4e8';
  ctx.beginPath();
  ctx.arc(s * 0.6, -s * 0.14, Math.max(2, s * 0.09), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#15252c';
  ctx.beginPath();
  ctx.arc(s * 0.63, -s * 0.14, Math.max(1, s * 0.045), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export interface JournalStats {
  meals: number;
  bonds: number;
  duels: number;
  escapes: number;
  photographs: number;
  deepest: number;
  minutes: number;
  habitats: string[];
  bestDepth: Record<string, number>;
  encounters: Record<string, number>;
}

export interface UiCallbacks {
  onPlay(def: CreatureDef): void;
  onResume(): void;
  onMenu(): void;
  onToggleGuide(): void;
  onSound(): void;
  onGuideComplete(): void;
  onDaily?: () => void;
  onDeletePhoto?: (id: number) => void;
}

export class Interface {
  private el: Elements;
  private rough: RoughCanvas;
  private selected: CreatureDef;
  private filtered: CreatureDef[];
  private zoneFilter: Zone | 'all' = 'all';
  private sortMode: 'popularity' | 'name' | 'rarity' = 'popularity';
  private bioMode = 'all';
  private pixelArt = false;
  private mastery: Record<string, number> = {};
  private sanctuaryTier = 0;
  private query = '';
  private discovered = new Set<string>();
  private failedThumbs = new Set<string>();
  private toastTimer = 0;
  private uiRng = new Rng(0x5eed1234);
  private journal: JournalStats = { meals: 0, bonds: 0, duels: 0, escapes: 0, photographs: 0, deepest: 0, minutes: 0, habitats: [], bestDepth: {}, encounters: {} };
  private portraitRng: Rng;
  private portraitCtx: CanvasRenderingContext2D;
  private cards = new Map<string, HTMLButtonElement>();
  private detach: Array<() => void> = [];
  private cardObserver: IntersectionObserver | null = null;
  private continueDef: CreatureDef | null = null;

  constructor(private catalog: Catalog, private callbacks: UiCallbacks) {
    const byId = (id: string): HTMLElement => {
      const node = document.getElementById(id);
      if (!node) throw new Error(`missing element ${id}`);
      return node;
    };
    this.el = {
      menu: byId('menu'),
      boot: byId('boot'),
      grid: byId('grid'),
      search: byId('search') as HTMLInputElement,
      sort: byId('sort') as HTMLSelectElement,
      bioFilter: byId('bioFilter') as HTMLSelectElement,
      artBtn: byId('artBtn') as HTMLButtonElement,
      pixelPortrait: byId('pixelPortrait') as HTMLImageElement,
      thumbPortrait: byId('thumbPortrait') as HTMLImageElement,
      count: byId('count'),
      name: byId('dName'),
      sci: byId('dSci'),
      blurb: byId('dBlurb'),
      stats: byId('dStats'),
      traits: byId('dTraits'),
      bio: byId('dBio'),
      play: byId('playBtn') as HTMLButtonElement,
      random: byId('randomBtn') as HTMLButtonElement,
      guide: byId('guide'),
      guideList: byId('guideList'),
      journalStats: byId('journalStats'),
      photoAlbum: byId('photoAlbum'),
      guideClose: byId('guideClose') as HTMLButtonElement,
      guideOpen: byId('guideOpen') as HTMLButtonElement,
      pause: byId('pause'),
      pauseTip: byId('pauseTip'),
      resume: byId('resumeBtn') as HTMLButtonElement,
      menuBtn: byId('menuBtn') as HTMLButtonElement,
      toast: byId('toast'),
      portrait: byId('portrait') as HTMLCanvasElement,
      achievementGrid: byId('achievementGrid'),
      zone: byId('dZone'),
      rarity: byId('dRarity'),
      mark: byId('dMark'),
      chips: Array.from(document.querySelectorAll<HTMLButtonElement>('.chip[data-zone]')),
      searchClear: document.getElementById('searchClear') as HTMLButtonElement | null,
      continueBtn: document.getElementById('continueBtn') as HTMLButtonElement | null,
      dailyBtn: document.getElementById('dailyBtn') as HTMLButtonElement | null,
    };
    this.refreshZoneChipCounts();
    const context = this.el.portrait.getContext('2d');
    if (!context) throw new Error('portrait canvas unavailable');
    this.portraitCtx = context;
    this.rough = rough.canvas(this.el.portrait);
    this.selected = catalog.creatures[0];
    this.filtered = catalog.creatures.slice();
    this.portraitRng = new Rng(hashString(this.selected.id));

    this.el.bioFilter.replaceChildren();
    const bioOptions = document.createElement('option');
    bioOptions.value = 'all';
    bioOptions.textContent = 'Any biology';
    this.el.bioFilter.append(bioOptions);
    for (const [id, info] of Object.entries(BIOLOGY)) {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = info.name;
      this.el.bioFilter.append(option);
    }
    try {
      this.pixelArt = localStorage.getItem('pelagic-art') === 'pixel';
    } catch {
      void 0;
    }
    this.applyArt();
    this.listen(this.el.artBtn, 'click', (() => {
      this.pixelArt = !this.pixelArt;
      try {
        localStorage.setItem('pelagic-art', this.pixelArt ? 'pixel' : 'painted');
      } catch {
        void 0;
      }
      this.applyArt();
      this.callbacks.onSound();
    }) as EventListener);
    this.listen(this.el.search, 'input', (() => {
      this.query = this.el.search.value.toLowerCase().trim();
      this.applyFilter();
    }) as EventListener);
    if (this.el.searchClear) {
      const searchClear = this.el.searchClear;
      this.listen(searchClear, 'click', (() => {
        this.el.search.value = '';
        this.query = '';
        this.applyFilter();
        this.el.search.focus();
      }) as EventListener);
    }
    for (const chip of this.el.chips) {
      this.listen(chip, 'click', (() => {
        const zone = chip.dataset.zone ?? 'all';
        this.zoneFilter = zone === 'all' ? 'all' : zone as Zone;
        for (const other of this.el.chips) other.classList.toggle('on', other === chip);
        this.applyFilter();
        this.callbacks.onSound();
      }) as EventListener);
    }
    this.listen(this.el.bioFilter, 'change', (() => {
      this.bioMode = this.el.bioFilter.value;
      this.applyFilter();
      this.callbacks.onSound();
    }) as EventListener);
    this.listen(this.el.sort, 'change', (() => {
      this.sortMode = this.el.sort.value as 'popularity' | 'name' | 'rarity';
      this.applyFilter();
      this.callbacks.onSound();
    }) as EventListener);
    this.listen(document, 'keydown', ((event: KeyboardEvent) => {
      if (this.el.menu.classList.contains('hidden')) return;
      if (event.defaultPrevented) return;
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement
        || target instanceof HTMLTextAreaElement) return;
      if (event.code === 'Enter' && target instanceof HTMLButtonElement) return;
      const active = document.activeElement;
      if (active instanceof HTMLInputElement || active instanceof HTMLSelectElement) return;
      if (event.code === 'ArrowRight' || event.code === 'ArrowDown' || event.code === 'ArrowLeft' || event.code === 'ArrowUp') {
        event.preventDefault();
        const index = this.filtered.indexOf(this.selected);
        const step = event.code === 'ArrowRight' || event.code === 'ArrowDown' ? 1 : -1;
        const next = this.filtered[(index + step + this.filtered.length) % this.filtered.length];
        if (next) {
          this.select(next);
          this.cards.get(next.id)?.scrollIntoView({ block: 'nearest' });
          this.callbacks.onSound();
        }
      } else if (event.code === 'Enter') {
        this.callbacks.onPlay(this.selected);
      }
    }) as EventListener);
    this.listen(this.el.thumbPortrait, 'load', (() => {
      if (this.el.thumbPortrait.dataset.slug) this.el.thumbPortrait.classList.add('loaded');
    }) as EventListener);
    this.listen(this.el.thumbPortrait, 'error', (() => {
      const slug = this.el.thumbPortrait.dataset.slug;
      if (slug) this.failedThumbs.add(slug);
      this.el.thumbPortrait.classList.remove('loaded');
      this.el.thumbPortrait.removeAttribute('src');
      delete this.el.thumbPortrait.dataset.slug;
    }) as EventListener);
    this.listen(this.el.play, 'click', (() => this.callbacks.onPlay(this.selected)) as EventListener);
    this.listen(this.el.random, 'click', (() => {
      const pick = this.filtered[Math.floor(this.uiRng.next() * this.filtered.length)] ?? this.selected;
      this.select(pick);
      this.el.portrait.classList.remove('spin');
      void this.el.portrait.offsetWidth;
      this.el.portrait.classList.add('spin');
      this.callbacks.onSound();
    }) as EventListener);
    if (this.el.continueBtn) {
      const continueBtn = this.el.continueBtn;
      this.listen(continueBtn, 'click', (() => {
        if (this.continueDef) this.select(this.continueDef);
      }) as EventListener);
    }
    if (this.el.dailyBtn) {
      const dailyBtn = this.el.dailyBtn;
      this.listen(dailyBtn, 'click', (() => this.callbacks.onDaily?.()) as EventListener);
    }
    this.listen(this.el.photoAlbum, 'click', (((event: Event) => {
      const target = event.target instanceof Element ? event.target.closest('.photo-delete') as HTMLElement | null : null;
      if (!target) return;
      const photoId = Number(target.dataset.photoId);
      if (!Number.isNaN(photoId)) this.callbacks.onDeletePhoto?.(photoId);
    }) as EventListener));
    this.listen(this.el.guideClose, 'click', (() => this.callbacks.onResume()) as EventListener);
    this.listen(this.el.guideOpen, 'click', (() => this.showGuide(this.journal)) as EventListener);
    this.listen(this.el.resume, 'click', (() => this.callbacks.onResume()) as EventListener);
    this.listen(this.el.menuBtn, 'click', (() => this.callbacks.onMenu()) as EventListener);

    try {
      const saved = localStorage.getItem('pelagic-discovered');
      if (saved) {
        const parsed = StringArraySchema.safeParse(JSON.parse(saved));
        if (parsed.success) for (const value of parsed.data) this.discovered.add(value);
      }
    } catch {
      void 0;
    }
    try {
      const last = localStorage.getItem('pelagic-last');
      if (last) {
        const found = this.catalog.creatures.find((creature) => creature.id === last);
        if (found) this.selected = found;
      }
    } catch {
      void 0;
    }
    this.buildGrid();
    this.select(this.selected);
    this.refreshContinueBtn();
    this.refreshDailyBtn();
  }

  private listen(target: EventTarget, type: string, handler: EventListener): void {
    target.addEventListener(type, handler);
    this.detach.push(() => target.removeEventListener(type, handler));
  }

  private refreshZoneChipCounts(): void {
    for (const chip of this.el.chips) {
      const zone = chip.dataset.zone;
      if (!zone || zone === 'all') continue;
      const label = (chip.textContent ?? '').trim().replace(/\s*\(\d+\)\s*$/, '');
      if (!label) continue;
      const count = this.catalog.creatures.filter((def) => def.zone === zone).length;
      chip.textContent = `${label} (${count})`;
    }
  }

  private refreshContinueBtn(): void {
    const btn = this.el.continueBtn;
    if (!btn) return;
    let last: string | null = null;
    try {
      last = localStorage.getItem('pelagic-last');
    } catch {
      void 0;
    }
    const found = last ? this.catalog.creatures.find((creature) => creature.id === last) ?? null : null;
    this.continueDef = found;
    if (!found) {
      btn.classList.add('hidden');
      return;
    }
    btn.textContent = `Continue as ${found.name}`;
    btn.setAttribute('aria-label', `Continue as ${found.name}`);
    btn.classList.remove('hidden');
  }

  refreshDailyBtn(): void {
    const btn = this.el.dailyBtn;
    if (!btn) return;
    let state: { date?: unknown; complete?: unknown; doneTasks?: unknown } | null = null;
    try {
      const raw = localStorage.getItem('pelagic-daily-state');
      if (raw) state = JSON.parse(raw) as { date?: unknown; complete?: unknown; doneTasks?: unknown };
    } catch {
      void 0;
    }
    const today = new Date().toISOString().slice(0, 10);
    if (state?.date === today) {
      btn.textContent = state.complete ? "Today's tide · done ✓" : `Today's tide · ${Array.isArray(state.doneTasks) ? state.doneTasks.length : 0}/4`;
    } else {
      btn.textContent = "Today's tide";
    }
  }

  private applyFilter(): void {
    this.filtered = this.catalog.creatures.filter((def) => {
      if (this.zoneFilter !== 'all' && def.zone !== this.zoneFilter) return false;
      if (this.bioMode !== 'all' && !def.bioFunctions.includes(this.bioMode)) return false;
      if (!this.query) return true;
      return `${def.name} ${def.scientific} ${def.group} ${def.traits.join(' ')}`.toLowerCase().includes(this.query);
    });
    this.filtered.sort((a, b) => {
      if (this.sortMode === 'name') return a.name.localeCompare(b.name);
      if (this.sortMode === 'rarity') {
        const order: Record<string, number> = { legendary: 0, rare: 1, uncommon: 2, common: 3 };
        return (order[a.rarity] ?? 4) - (order[b.rarity] ?? 4) || b.popularity - a.popularity;
      }
      return b.popularity - a.popularity;
    });
    this.el.count.textContent = `${this.filtered.length} creatures`;
    this.buildGrid();
  }

  setMastery(ranks: Record<string, number>, tier: number): void {
    this.mastery = ranks;
    this.sanctuaryTier = tier;
    this.buildGrid();
    if (!this.el.guide.classList.contains('hidden')) this.showGuide(this.journal);
    if (!this.el.menu.classList.contains('hidden')) this.select(this.selected);
  }

  private updateThumbPortrait(def: CreatureDef): void {
    const slug = fishThumbSlug(def.scientific);
    const img = this.el.thumbPortrait;
    img.classList.remove('loaded');
    if (!slug || this.failedThumbs.has(slug)) {
      delete img.dataset.slug;
      img.removeAttribute('src');
      return;
    }
    img.dataset.slug = slug;
    img.src = fishThumbUrl(slug);
    if (img.complete && img.naturalWidth > 0) img.classList.add('loaded');
  }

  private applyArt(): void {
    this.el.grid.classList.toggle('pixel', this.pixelArt);
    this.el.menu.classList.toggle('pixel', this.pixelArt);
    this.el.artBtn.textContent = this.pixelArt ? 'Art: Pixel' : 'Art: Painted';
    this.el.artBtn.classList.toggle('on', this.pixelArt);
  }

  private buildGrid(): void {
    this.cardObserver?.disconnect();
    this.cardObserver = null;
    this.el.grid.replaceChildren();
    this.cards.clear();
    const artByCard = new Map<Element, { art: HTMLCanvasElement; def: CreatureDef }>();
    const pendingArt: Array<{ card: HTMLButtonElement; art: HTMLCanvasElement; def: CreatureDef }> = [];
    if (typeof IntersectionObserver !== 'undefined') {
      this.cardObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const pending = artByCard.get(entry.target);
          if (!pending) continue;
          artByCard.delete(entry.target);
          this.cardObserver?.unobserve(entry.target);
          drawCardArt(pending.art, pending.def);
        }
      }, { root: this.el.grid, threshold: 0.01 });
    }
    const fragment = document.createDocumentFragment();
    for (const def of this.filtered.slice(0, 400)) {
      const card = document.createElement('button');
      card.className = 'card';
      card.type = 'button';
      const swatch = document.createElement('div');
      swatch.className = 'swatch';
      const art = document.createElement('canvas');
      art.className = 'card-art';
      art.width = 240;
      art.height = 108;
      if (this.cardObserver) pendingArt.push({ card, art, def });
      else drawCardArt(art, def);
      const pixel = document.createElement('img');
      pixel.className = 'pixel-art';
      pixel.alt = '';
      pixel.src = pixelSprites[def.body as keyof typeof pixelSprites] ?? '';
      const thumbSlug = fishThumbSlug(def.scientific);
      let thumb: HTMLImageElement | null = null;
      if (thumbSlug && !this.failedThumbs.has(thumbSlug)) {
        thumb = document.createElement('img');
        thumb.className = 'fish-thumb';
        thumb.alt = '';
        thumb.setAttribute('aria-hidden', 'true');
        thumb.loading = 'lazy';
        thumb.dataset.slug = thumbSlug;
        thumb.addEventListener('load', () => {
          if (thumb?.dataset.slug === thumbSlug) thumb.classList.add('loaded');
        });
        thumb.addEventListener('error', () => {
          this.failedThumbs.add(thumbSlug);
          thumb?.remove();
        });
        thumb.src = fishThumbUrl(thumbSlug);
        if (thumb.complete && thumb.naturalWidth > 0) thumb.classList.add('loaded');
      }
      if (thumb) swatch.append(art, thumb, pixel);
      else swatch.append(art, pixel);
      const name = document.createElement('div');
      name.className = 'nm';
      name.textContent = def.name;
      const sci = document.createElement('div');
      sci.className = 'sci';
      sci.textContent = def.scientific;
      const badge = document.createElement('div');
      badge.className = 'badge';
      badge.textContent = def.zone.toUpperCase();
      const meta = document.createElement('div');
      meta.className = 'meta';
      const rarity = document.createElement('span');
      rarity.className = 'rarity';
      rarity.textContent = def.rarity === 'legendary' ? '★★' : def.rarity === 'rare' ? '★' : '·';
      const rank = document.createElement('span');
      rank.className = 'rank-pips';
      rank.textContent = '◆'.repeat(this.mastery[def.id] ?? 0);
      const glyphs = document.createElement('span');
      glyphs.className = 'glyphs';
      glyphs.textContent = def.bioFunctions.slice(0, 3).map((id) => BIOLOGY[id]?.glyph ?? '').join(' ');
      meta.append(rarity, rank, glyphs);
      card.append(swatch, name, sci, meta, badge);
      if (this.discovered.has(def.id)) {
        const known = document.createElement('div');
        known.className = 'known';
        known.textContent = '✓';
        card.append(known);
      }
      card.classList.toggle('on', def.id === this.selected.id);
      card.addEventListener('click', () => {
        this.select(def);
        this.callbacks.onSound();
      });
      if (window.matchMedia('(hover: hover)').matches && !document.body.classList.contains('reduced-motion')) {
        VanillaTilt.init(card, { max: 5, speed: 480, scale: 1.015, glare: false });
      }
      this.cards.set(def.id, card);
      fragment.append(card);
    }
    this.el.grid.append(fragment);
    if (this.cardObserver) {
      for (const pending of pendingArt) {
        artByCard.set(pending.card, { art: pending.art, def: pending.def });
        this.cardObserver.observe(pending.card);
      }
    }
  }

  select(def: CreatureDef): void {
    this.selected = def;
    this.portraitRng = new Rng(hashString(def.id));
    this.el.name.textContent = def.name;
    this.el.sci.textContent = `${def.scientific} · ${def.group}`;
    this.el.zone.textContent = def.zone.toUpperCase();
    this.el.rarity.textContent = def.rarity.toUpperCase();
    this.el.mark.textContent = BIOLOGY[def.bioFunctions[0]]?.glyph ?? '✧';
    this.el.blurb.textContent = def.blurb;
    this.el.stats.replaceChildren();
    const moves: Record<Movement, string> = {
      undulate: 'Body wave', thunniform: 'Tuna tail', anguilliform: 'Eel ripple',
      pulsing: 'Bell pulse', jet: 'Jet burst', gliding: 'Wing glide',
      paddling: 'Limb paddle', walking: 'Bottom walking', crawling: 'Slow crawl', drifting: 'Drifts with currents',
    };
    const facts: Array<[string, string]> = [
      ['Length', def.size < 1 ? `${Math.round(def.size * 100)} cm` : `${def.size.toFixed(1)} m`],
      ['Depth', `${def.depth[0]}–${def.depth[1]} m`],
      ['Motion', moves[def.movement]],
      ['Breath', def.traits.includes('air-breather') ? 'Air at surface' : 'Oxygen from water'],
      ['Active', def.behavior.diel === 'nocturnal' ? 'After dark' : def.behavior.diel === 'diurnal' ? 'By daylight' : 'Any hour'],
      ['Gift', def.ability === 'none' ? 'Quiet resilience' : def.ability.charAt(0).toUpperCase() + def.ability.slice(1)],
      ['Mastery', `Rank ${this.mastery[def.id] ?? 0}`],
    ];
    for (const [label, value] of facts) {
      const row = document.createElement('div');
      row.className = 'fact';
      const title = document.createElement('span');
      title.textContent = label;
      const detail = document.createElement('b');
      detail.textContent = value;
      row.append(title, detail);
      this.el.stats.append(row);
    }
    const stats: Array<[string, number, number]> = [
      ['Speed', def.speed * 100, 100],
      ['Health', def.stats.health, 130],
      ['Oxygen', def.stats.oxygen, 170],
      ['Sense', def.stats.sense, 100],
    ];
    for (const [label, value, max] of stats) {
      const row = document.createElement('div');
      row.className = 'stat';
      const title = document.createElement('span');
      title.textContent = label;
      const track = document.createElement('div');
      track.className = 'bar';
      const fill = document.createElement('i');
      fill.style.width = `${clamp01(value / max) * 100}%`;
      track.append(fill);
      row.append(title, track);
      this.el.stats.append(row);
    }
    const statsLabel = document.createElement('div');
    statsLabel.className = 'section-label';
    statsLabel.textContent = 'Vital signs';
    this.el.stats.prepend(statsLabel);
    this.el.traits.replaceChildren();
    const traitLabel = document.createElement('div');
    traitLabel.className = 'section-label';
    traitLabel.textContent = 'Adaptations';
    this.el.traits.append(traitLabel);
    for (const id of def.bioFunctions.slice(0, 6)) {
      const info = BIOLOGY[id];
      if (!info) continue;
      const badge = document.createElement('span');
      badge.className = 'trait bio-chip';
      badge.textContent = `${info.glyph} ${info.name}`;
      badge.title = info.description;
      this.el.traits.append(badge);
    }
    for (const trait of [def.habitat, def.diet, ...def.traits.slice(0, 3)]) {
      const badge = document.createElement('span');
      badge.className = 'trait';
      badge.textContent = trait;
      this.el.traits.append(badge);
    }
    this.el.pixelPortrait.src = pixelSprites[def.body as keyof typeof pixelSprites] ?? '';
    this.updateThumbPortrait(def);
    this.el.bio.replaceChildren();
    const notesLabel = document.createElement('div');
    notesLabel.className = 'section-label';
    notesLabel.textContent = 'Field notes';
    this.el.bio.append(notesLabel);
    for (const note of def.bioNotes.slice(0, 2)) {
      const line = document.createElement('div');
      const bullet = document.createElement('b');
      bullet.textContent = '✧ ';
      line.append(bullet, document.createTextNode(note));
      this.el.bio.append(line);
    }
    for (const [id, card] of this.cards) card.classList.toggle('on', id === def.id);
    this.drawPortrait(0);
  }

  private drawPortrait(time: number): void {
    const ctx = this.portraitCtx;
    const c = this.el.portrait;
    const w = c.width;
    const h = c.height;
    const def = this.selected;
    const rng = this.portraitRng.fork(Math.floor(time * 0.5));
    const gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, def.colors[2]);
    gradient.addColorStop(0.55, def.colors[0]);
    gradient.addColorStop(1, '#082f3a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = '#e9fbef';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i += 1) {
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.5, 40 + i * 28 + Math.sin(time * 0.7 + i) * 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 14; i += 1) {
      const bx = (i * 67 + time * 9 * (1 + (i % 3) * 0.3)) % (w + 30) - 15;
      const by = h - ((i * 41 + time * 14) % (h + 30));
      ctx.fillStyle = `rgba(235,252,248,${0.12 + (i % 4) * 0.05})`;
      ctx.beginPath();
      ctx.arc(bx, by, 2 + (i % 4), 0, Math.PI * 2);
      ctx.fill();
    }

    const cx = w * 0.5;
    const cy = h * 0.52 + Math.sin(time * 1.4) * 5;
    const bodyColor = def.colors[0];
    const accent = def.colors[2];
    const belly = def.colors[1];
    const rot = Math.sin(time * 1.1) * 0.05;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);

    const tailWave = Math.sin(time * 4.2) * 12;
    ctx.fillStyle = accent;
    ctx.beginPath();
    if (def.body === 'jelly') {
      ctx.moveTo(-40, 0);
      ctx.quadraticCurveTo(-40, -50, 0, -52);
      ctx.quadraticCurveTo(40, -50, 40, 0);
      ctx.closePath();
    } else     if (def.body === 'ray') {
      ctx.moveTo(-10, -6);
      ctx.quadraticCurveTo(-90, -52 + tailWave, -110, 8);
      ctx.quadraticCurveTo(-50, 24, 0, 18);
      ctx.quadraticCurveTo(50, 24, 110, 8);
      ctx.quadraticCurveTo(90, -52 - tailWave, 10, -6);
      ctx.closePath();
    } else {
      ctx.moveTo(-62, -6);
      ctx.lineTo(-112, -38 + tailWave);
      ctx.lineTo(-100, 0);
      ctx.lineTo(-112, 38 + tailWave);
      ctx.closePath();
    }
    ctx.fill();

    const bodyGradient = ctx.createLinearGradient(-60, -40, 60, 40);
    bodyGradient.addColorStop(0, belly);
    bodyGradient.addColorStop(0.6, bodyColor);
    bodyGradient.addColorStop(1, accent);
    ctx.fillStyle = bodyGradient;
    ctx.beginPath();
    const bw = def.body === 'whale' || def.body === 'shark' ? 92 : 70;
    const bh = def.body === 'ray' ? 20 : def.body === 'jelly' ? 48 : 40;
    ctx.ellipse(0, 0, bw, bh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,40,52,0.55)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.moveTo(-10, -bh + 2);
    ctx.quadraticCurveTo(4, -bh - 28 + Math.sin(time * 3) * 3, 30, -bh + 6);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    const portraitName = def.name.toLowerCase();
    if (def.body === 'shark') {
      ctx.fillStyle = belly;
      ctx.beginPath();
      ctx.moveTo(bw - 8, -bh * 0.5);
      ctx.quadraticCurveTo(bw + 34, -bh * 0.08, bw + 30, bh * 0.18);
      ctx.quadraticCurveTo(bw + 12, bh * 0.42, bw - 8, bh * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(8,40,52,0.45)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(bw * 0.42 - i * 9, -bh * 0.35);
        ctx.lineTo(bw * 0.4 - i * 9, bh * 0.2);
        ctx.stroke();
      }
      if (/hammer/.test(portraitName)) {
        ctx.fillStyle = bodyColor;
        ctx.beginPath();
        ctx.ellipse(bw * 0.72, -bh * 0.1, 14, bw * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (def.body === 'whale') {
      ctx.fillStyle = 'rgba(246,241,226,0.55)';
      for (let i = 0; i < 5; i += 1) {
        ctx.beginPath();
        ctx.moveTo(-bw * 0.4 + i * 14, bh * 0.25);
        ctx.lineTo(-bw * 0.5 + i * 14, bh * 0.92);
        ctx.lineTo(-bw * 0.3 + i * 14, bh * 0.25);
        ctx.fill();
      }
    } else if (def.body === 'dolphin') {
      ctx.fillStyle = belly;
      ctx.beginPath();
      ctx.moveTo(bw - 10, -bh * 0.18);
      ctx.lineTo(bw + 30, -bh * 0.06);
      ctx.lineTo(bw - 8, bh * 0.18);
      ctx.closePath();
      ctx.fill();
    } else if (def.body === 'turtle') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, bw * 0.62, bh * 0.78, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(i * bw * 0.28, -bh * 0.7);
        ctx.lineTo(i * bw * 0.28, bh * 0.7);
        ctx.stroke();
      }
    } else if (def.body === 'penguin') {
      ctx.fillStyle = belly;
      ctx.beginPath();
      ctx.ellipse(bw * 0.12, bh * 0.08, bw * 0.5, bh * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (def.body === 'jelly' || def.body === 'squid' || def.body === 'octopus' || def.body === 'anemone') {
      ctx.strokeStyle = belly;
      ctx.lineWidth = 3;
      for (let i = 0; i < 7; i += 1) {
        const x = -40 + i * 13;
        ctx.beginPath();
        ctx.moveTo(x, bh * 0.7);
        ctx.quadraticCurveTo(x + Math.sin(time * 2 + i) * 10, bh + 22, x + Math.cos(time * 1.6 + i) * 8, bh + 48);
        ctx.stroke();
      }
    }
    if (def.body === 'starfish' || def.body === 'urchin') {
      for (let i = 0; i < 9; i += 1) {
        const angle = (i / 9) * Math.PI * 2 + time * 0.1;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * 30, Math.sin(angle) * 22);
        ctx.lineTo(Math.cos(angle) * 56, Math.sin(angle) * 44);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#f7f4e8';
    ctx.beginPath();
    ctx.arc(bw * 0.55, -bh * 0.22, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#15252c';
    ctx.beginPath();
    ctx.arc(bw * 0.58, -bh * 0.22, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    this.rough.rectangle(8, 8, w - 16, h - 16, {
      stroke: 'rgba(246,241,226,0.5)',
      strokeWidth: 1.4,
      roughness: 1.4,
      bowing: 0.9,
      seed: hashString(def.id) % 100000,
    });
    void rng;
  }

  update(dt: number, time: number): void {
    if (!this.el.menu.classList.contains('hidden')) this.drawPortrait(time);
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.el.toast.classList.remove('show');
    }
  }

  toast(message: string, duration = 2.6): void {
    this.el.toast.textContent = message;
    this.el.toast.classList.add('show');
    this.toastTimer = duration;
  }

  discover(id: string): boolean {
    const isNew = !this.discovered.has(id);
    this.discovered.add(id);
    if (isNew) {
      try {
        localStorage.setItem('pelagic-discovered', JSON.stringify([...this.discovered]));
      } catch {
        void 0;
      }
      if (this.discovered.size === this.catalog.creatures.length) this.callbacks.onGuideComplete();
    }
    return isNew;
  }

  get discoveredCount(): number {
    return this.discovered.size;
  }

  hasDiscovered(id: string): boolean {
    return this.discovered.has(id);
  }

  get discoveredIds(): string[] {
    return [...this.discovered];
  }

  showMenu(): void {
    this.refreshContinueBtn();
    this.refreshDailyBtn();
    this.applyFilter();
    this.el.boot.classList.add('hidden');
    this.el.menu.classList.remove('hidden');
    this.el.guide.classList.add('hidden');
    this.el.pause.classList.add('hidden');
  }

  hideMenu(): void {
    this.el.boot.classList.add('hidden');
    this.el.menu.classList.add('hidden');
  }

  showPause(tip: string): void {
    this.el.pauseTip.textContent = tip;
    this.el.pause.classList.remove('hidden');
  }

  hidePause(): void {
    this.el.pause.classList.add('hidden');
  }

  setJournal(journal: JournalStats): void {
    this.journal = journal;
  }

  setAchievements(items: AchievementView[]): void {
    this.el.achievementGrid.replaceChildren();
    for (const item of items) {
      const node = document.createElement('div');
      node.className = `achievement${item.unlocked ? '' : ' locked'}`;
      node.title = item.unlocked ? 'Unlocked' : 'Locked';
      const glyph = document.createElement('div');
      glyph.className = 'glyph';
      glyph.textContent = item.unlocked ? item.glyph : '◇';
      const copy = document.createElement('div');
      const name = document.createElement('div');
      name.className = 'nm';
      name.textContent = item.name;
      const desc = document.createElement('div');
      desc.className = 'desc';
      desc.textContent = item.description;
      copy.append(name, desc);
      node.append(glyph, copy);
      this.el.achievementGrid.append(node);
    }
  }

  setAlbum(photos: Array<{ id?: number; data: string; creature: string }>): void {
    this.el.photoAlbum.replaceChildren();
    for (const photo of photos) {
      const figure = document.createElement('figure');
      figure.className = 'photo-item';
      const link = document.createElement('a');
      link.href = photo.data;
      link.download = `pelagic-${photo.creature}.${photo.data.startsWith('data:image/jpeg') ? 'jpg' : 'png'}`;
      link.target = '_blank';
      link.rel = 'noopener';
      const image = document.createElement('img');
      image.src = photo.data;
      image.alt = `Photograph of ${photo.creature}`;
      image.title = photo.creature;
      link.append(image);
      figure.append(link);
      if (photo.id !== undefined) {
        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'photo-delete';
        deleteBtn.textContent = '×';
        deleteBtn.dataset.photoId = String(photo.id);
        deleteBtn.setAttribute('aria-label', `Delete photo of ${photo.creature}`);
        figure.append(deleteBtn);
      }
      this.el.photoAlbum.append(figure);
    }
  }

  showGuide(journal: JournalStats): void {
    this.el.journalStats.replaceChildren();
    const entries: Array<[string, string]> = [
      [`${journal.meals}`, 'Meals shared'],
      [`${journal.bonds}`, 'Young raised'],
      [`${journal.duels}`, 'Duels won'],
      [`${journal.escapes}`, 'Escapes'],
      [`${journal.photographs}`, 'Moments kept'],
      [`${Math.round(journal.deepest)} m`, 'Deepest dive'],
      [`${Math.floor(journal.minutes)}`, 'Minutes adrift'],
      [`${journal.habitats.length}/4`, 'Habitats visited'],
      [`${this.sanctuaryTier}`, 'Sanctuary tier'],
    ];
    for (const [value, label] of entries) {
      const cell = document.createElement('div');
      const bold = document.createElement('b');
      bold.textContent = value;
      const caption = document.createElement('span');
      caption.textContent = label;
      cell.append(bold, caption);
      this.el.journalStats.append(cell);
    }
    this.el.guideList.replaceChildren();
    for (const def of this.catalog.creatures) {
      const known = this.discovered.has(def.id);
      const entry = document.createElement('div');
      entry.className = `entry${known ? '' : ' locked'}`;
      const title = document.createElement('b');
      title.textContent = known ? def.name : 'Undiscovered';
      const sub = document.createElement('span');
      const best = journal.bestDepth[def.id] ?? 0;
      const seen = journal.encounters[def.id] ?? 0;
      sub.textContent = known
        ? `${def.scientific} · ${def.habitat} · best ${Math.round(best)} m · met ${seen}× · rank ${this.mastery[def.id] ?? 0}`
        : `${def.group} · some waters still hold mysteries`;
      if (known && def.bioFunctions.length > 0) {
        const bio = document.createElement('span');
        bio.className = 'entry-bio';
        bio.textContent = def.bioFunctions.slice(0, 4).map((id) => BIOLOGY[id]?.name ?? id).join(' · ');
        entry.append(bio);
      }
      entry.append(title, sub);
      this.el.guideList.append(entry);
    }
    this.el.guide.classList.remove('hidden');
  }

  hideGuide(): void {
    this.el.guide.classList.add('hidden');
  }

  get isGuideOpen(): boolean {
    return !this.el.guide.classList.contains('hidden');
  }

  dispose(): void {
    this.cardObserver?.disconnect();
    this.cardObserver = null;
    for (const remover of this.detach) remover();
    this.detach.length = 0;
  }
}
