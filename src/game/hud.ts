import rough from 'roughjs';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import type { CreatureDef, Zone } from '../data/types';
import type { PlayerSnapshot } from './player';
import { BIOLOGY } from './biology';
import { clamp01, formatDepth, lerp } from '../util/math';

export interface HudState {
  player: PlayerSnapshot;
  def: CreatureDef;
  zone: Zone;
  daylight: number;
  growthGoal: number;
  masteryRank: number;
  xp: number;
  discovered: number;
  total: number;
  nearby: Array<{ name: string; distance: number }>;
  objective: string;
  foodHint: string;
  kinNear: boolean;
  activeBio: Array<{ glyph: string; label: string; color: string }>;
  event: string;
  day: number;
  home: string;
  preferredDepth: [number, number];
  currentX: number;
  currentZ: number;
  yaw: number;
  threat: boolean;
  calm: boolean;
  bondReady: number;
  fps: number;
}

interface Blip {
  x: number;
  y: number;
  color: string;
  size: number;
}

export class Hud {
  reducedMotion = false;
  mode: 'minimal' | 'full' = 'minimal';
  private ctx: CanvasRenderingContext2D;
  private rough: RoughCanvas;
  private width = 1;
  private height = 1;
  private blips: Blip[] = [];
  private blipTimer = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D canvas unavailable');
    this.ctx = context;
    this.rough = rough.canvas(canvas);
  }

  resize(width: number, height: number, dpr: number): void {
    this.width = width;
    this.height = height;
    this.canvas.width = Math.max(1, Math.floor(width * dpr));
    this.canvas.height = Math.max(1, Math.floor(height * dpr));
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setBlips(blips: Blip[]): void {
    this.blips = blips;
  }

  clear(): void {
    this.ctx.clearRect(0, 0, this.width, this.height);
  }

  private panel(x: number, y: number, w: number, h: number, alpha = 0.55): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = `rgba(4, 34, 44, ${alpha})`;
    ctx.strokeStyle = 'rgba(246, 241, 226, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, [15, 4, 15, 4]);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private bar(x: number, y: number, w: number, label: string, value: number, max: number, color: string): void {
    const ctx = this.ctx;
    const ratio = clamp01(value / Math.max(1, max));
    ctx.font = '700 11px "Trebuchet MS", sans-serif';
    ctx.fillStyle = 'rgba(246,241,226,0.75)';
    ctx.textAlign = 'left';
    ctx.fillText(label.toUpperCase(), x, y - 4);
    ctx.fillStyle = 'rgba(246,241,226,0.12)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, 7, 4);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(2, w * ratio), 7, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(246,241,226,0.45)';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(value)}`, x + w, y - 4);
  }

  render(state: HudState, dt: number): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);
    this.blipTimer += dt;
    const compact = w < 760;
    const inset = compact ? 12 : 22;
    const full = this.mode === 'full';
    const panelW = full ? (compact ? 172 : 214) : (compact ? 168 : 196);
    const panelH = full ? 128 : 94;

    this.panel(inset, inset, panelW, panelH, 0.5);
    if (full) {
      ctx.fillStyle = '#f6f1e2';
      ctx.font = `800 ${compact ? 15 : 19}px "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(state.def.name, inset + 12, inset + 26);
      ctx.font = 'italic 11px "Trebuchet MS", sans-serif';
      ctx.fillStyle = 'rgba(246,241,226,0.55)';
      ctx.fillText(state.def.scientific, inset + 12, inset + 43);
      const glyphs = state.def.bioFunctions.slice(0, 7).map((id) => BIOLOGY[id]?.glyph ?? '').join(' ');
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(143,217,196,0.85)';
      ctx.font = '11px "Trebuchet MS", sans-serif';
      ctx.fillText(glyphs, inset + panelW - 12, inset + 26);
    }
    ctx.textAlign = 'left';
    const barW = panelW - 24;
    const barTop = inset + (full ? 59 : 16);
    this.bar(inset + 12, barTop, barW, 'Health', state.player.health, state.player.maxHealth, '#ef9a87');
    this.bar(inset + 12, barTop + 22, barW, 'Oxygen', state.player.oxygen, state.player.maxOxygen, '#8fd9c4');
    this.bar(inset + 12, barTop + 44, barW, 'Energy', state.player.stamina, state.player.maxStamina, '#e9c893');
    if (full && !compact) this.bar(inset + 12, barTop + 66, barW, 'Fullness', state.player.hunger, 100, '#f3d999');

    if (!this.reducedMotion && state.player.oxygen < state.player.maxOxygen * 0.3) {
      const pulse = 0.08 + Math.sin(performance.now() * 0.006) * 0.04;
      ctx.fillStyle = `rgba(239,154,135,${Math.max(0, pulse)})`;
      ctx.fillRect(0, 0, w, h);
    }

    if (full && !compact) {
      const dx = w - inset - 66;
      this.panel(dx - 12, inset, 78, 190, 0.46);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(246,241,226,0.6)';
      ctx.font = '700 9px "Trebuchet MS", sans-serif';
      ctx.fillText('DEPTH', dx + 27, inset + 16);
      const top = inset + 28;
      const bottom = inset + 168;
      ctx.strokeStyle = 'rgba(246,241,226,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(dx + 27, top);
      ctx.lineTo(dx + 27, bottom);
      ctx.stroke();
      const bandTop = lerp(top, bottom, clamp01(state.preferredDepth[0] / 200));
      const bandBottom = lerp(top, bottom, clamp01(Math.min(state.preferredDepth[1], 200) / 200));
      ctx.fillStyle = 'rgba(143,217,196,0.2)';
      ctx.fillRect(dx + 17, bandTop, 20, Math.max(2, bandBottom - bandTop));
      for (let metre = 0; metre <= 200; metre += 25) {
        const y = lerp(top, bottom, metre / 200);
        ctx.strokeStyle = 'rgba(246,241,226,0.3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(dx + 18, y);
        ctx.lineTo(dx + 27, y);
        ctx.stroke();
        if (metre % 50 === 0) {
          ctx.fillStyle = 'rgba(246,241,226,0.45)';
          ctx.font = '9px "Trebuchet MS", sans-serif';
          ctx.fillText(`${metre}`, dx + 12, y + 3);
        }
      }
      const markerY = lerp(top, bottom, clamp01(state.player.depth / 200));
      ctx.fillStyle = '#8fd9c4';
      ctx.beginPath();
      ctx.moveTo(dx + 27, markerY - 6);
      ctx.lineTo(dx + 36, markerY);
      ctx.lineTo(dx + 27, markerY + 6);
      ctx.lineTo(dx + 18, markerY);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f6f1e2';
      ctx.font = '700 11px "Trebuchet MS", sans-serif';
      ctx.fillText(formatDepth(state.player.depth), dx + 27, bottom + 15);
    }

    if (full) {
    const mapR = compact ? 54 : 76;
    const mx = w - inset - mapR - 8;
    const my = compact ? inset + 72 + mapR : h - inset - mapR - 8;
    ctx.save();
    ctx.fillStyle = 'rgba(4,34,44,0.55)';
    ctx.beginPath();
    ctx.arc(mx, my, mapR, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(mx, my, mapR - 4, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(20,78,86,0.55)';
    ctx.fillRect(mx - mapR, my - mapR, mapR * 2, mapR * 2);
    for (const blip of this.blips) {
      ctx.fillStyle = blip.color;
      ctx.globalAlpha = clamp01(1 - blip.size / 180);
      ctx.beginPath();
      ctx.arc(mx + blip.x, my + blip.y, Math.max(1.5, Math.min(4, blip.size * 0.07)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    this.rough.circle(mx, my, mapR, {
      stroke: 'rgba(246,241,226,0.55)',
      strokeWidth: 1.2,
      roughness: 1.1,
      bowing: 0.7,
      seed: 42,
    });
    ctx.fillStyle = '#ef9a87';
    ctx.beginPath();
    ctx.moveTo(mx, my - 8);
    ctx.lineTo(mx - 6, my + 6);
    ctx.lineTo(mx + 6, my + 6);
    ctx.closePath();
    ctx.fill();
    const flowAngle = Math.atan2(state.currentZ, state.currentX);
    ctx.save();
    ctx.translate(mx - mapR + 16, my + mapR - 16);
    ctx.rotate(flowAngle);
    ctx.fillStyle = 'rgba(143,217,196,0.9)';
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(246,241,226,0.65)';
    ctx.font = '700 9px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', mx + Math.sin(-state.yaw) * (mapR + 10), my - Math.cos(state.yaw) * (mapR + 10) + 4);
    ctx.restore();
    }

    ctx.textAlign = 'center';
    // On narrow screens the centred stack must drop below the bars panel
    // (and, in full mode, below the minimap): at y=inset+20 its lines ran
    // across both the panel and the DOM icon buttons at phone widths.
    let centreY = full && compact ? inset + 202 : compact ? inset + panelH + 24 : inset + 20;
    ctx.fillStyle = '#e9c893';
    ctx.font = '800 12px "Trebuchet MS", sans-serif';
    ctx.fillText(state.objective.toUpperCase(), w / 2, centreY);
    centreY += 18;
    if (state.foodHint) {
      ctx.fillStyle = '#8fd9c4';
      ctx.font = '700 10px "Trebuchet MS", sans-serif';
      ctx.fillText(state.foodHint, w / 2, centreY);
      centreY += 16;
    }
    if (state.activeBio.length > 0) {
      ctx.font = '700 12px "Trebuchet MS", sans-serif';
      const chips = state.activeBio.slice(0, 4);
      const spacing = 20;
      const startX = w / 2 - ((chips.length - 1) * spacing) / 2;
      for (const [index, chip] of chips.entries()) {
        ctx.fillStyle = '#bff4e8';
        ctx.fillText(chip.glyph, startX + index * spacing, centreY);
      }
      ctx.font = '10px "Trebuchet MS", sans-serif';
      centreY += 16;
    }
    if (full) {
      ctx.fillStyle = 'rgba(246,241,226,0.85)';
      ctx.font = '700 11px "Trebuchet MS", sans-serif';
      const zones: Record<Zone, string> = { reef: 'SUNLIT REEF', open: 'OPEN BLUE', deep: 'TWILIGHT DEEP', polar: 'POLAR SEAS' };
      ctx.fillText(`DAY ${state.day} · ${zones[state.zone]} · ${state.home}`, w / 2, centreY);
      centreY += 16;
    }
    ctx.font = '10px "Trebuchet MS", sans-serif';
    ctx.fillStyle = 'rgba(246,241,226,0.55)';
    ctx.fillText(`${state.player.breathing} · ${Math.round(state.fps)} fps`, w / 2, centreY);
    centreY += 18;
    if (state.event) {
      ctx.fillStyle = '#e9c893';
      ctx.font = '700 11px "Trebuchet MS", sans-serif';
      ctx.fillText(state.event.toUpperCase(), w / 2, centreY);
      centreY += 18;
    }
    // Low-oxygen cue (#63): PlayerSnapshot has no airBreather boolean; its
    // breathing string is 'Breathing air'/'Holding breath' for air breathers
    // and e.g. 'Extracting oxygen' for water breathers, so gate on those two
    // values (a plain "not from water" test would fire for water breathers
    // too, since none of their strings contain that phrase).
    const breathesAir =
      (state.player.breathing === 'Breathing air' || state.player.breathing === 'Holding breath') &&
      !state.player.breathing.toLowerCase().includes('from water');
    if (breathesAir && state.player.oxygen / Math.max(1, state.player.maxOxygen) < 0.3) {
      ctx.fillStyle = '#ef9a87';
      ctx.font = '800 11px "Trebuchet MS", sans-serif';
      ctx.fillText('LOW OXYGEN — SURFACE TO BREATHE', w / 2, centreY);
      centreY += 18;
    }
    if (state.calm) {
      ctx.fillStyle = '#8fd9c4';
      ctx.font = '800 10px "Trebuchet MS", sans-serif';
      ctx.fillText('CALM WATERS', w / 2, centreY);
      centreY += 18;
    }
    if (state.player.stress > 0.35) {
      ctx.fillStyle = '#e9c893';
      ctx.font = '700 10px "Trebuchet MS", sans-serif';
      ctx.fillText('OUTSIDE YOUR COMFORT ZONE', w / 2, centreY);
      centreY += 18;
    }
    if (state.threat) {
      ctx.fillStyle = '#ef9a87';
      ctx.font = '800 10px "Trebuchet MS", sans-serif';
      ctx.fillText('PREDATOR NEARBY', w / 2, centreY);
    }

    if (full && !compact) {
      const ax = inset + 12;
      const ay = h - inset - 42;
      const ready = state.player.abilityReady;
      ctx.strokeStyle = 'rgba(246,241,226,0.25)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(ax + 21, ay + 21, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = ready >= 1 ? '#8fd9c4' : '#e9c893';
      ctx.beginPath();
      ctx.arc(ax + 21, ay + 21, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ready);
      ctx.stroke();
      ctx.fillStyle = '#f6f1e2';
      ctx.font = '800 11px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(state.def.ability === 'none' ? 'CALL' : state.def.ability.toUpperCase().slice(0, 4), ax + 21, ay + 25);
      ctx.textAlign = 'left';
      ctx.font = '10px "Trebuchet MS", sans-serif';
      ctx.fillStyle = 'rgba(246,241,226,0.6)';
      ctx.fillText('Q / B · call', ax + 50, ay + 25);
      const foodOk = state.player.hunger > 60;
      const sizeOk = state.player.growth > 55;
      const kinOk = state.kinNear;
      ctx.fillStyle = foodOk && sizeOk && kinOk ? '#e9c893' : 'rgba(246,241,226,0.4)';
      ctx.fillText(`R · food ${foodOk ? '✓' : '·'} size ${sizeOk ? '✓' : '·'} kin ${kinOk ? '✓' : '·'}`, ax + 50, ay + 41);
    }

    if (full) {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(246,241,226,0.6)';
      ctx.font = '10px "Trebuchet MS", sans-serif';
      const growth = clamp01(state.player.growth / state.growthGoal);
      // On compact screens lift the rank line clear of the touch stick/buttons.
      const rankY = compact ? h - inset - 132 : h - inset - 8;
      ctx.fillText(`RANK ${state.masteryRank} · ${state.xp} XP · GROWTH ${Math.round(growth * 100)}% · ${state.discovered}/${state.total} DISCOVERED`, w / 2, rankY);
    }

    if (state.nearby.length > 0 && full && !compact) {
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(246,241,226,0.85)';
      ctx.font = '700 12px "Trebuchet MS", sans-serif';
      ctx.fillText(state.nearby[0].name, inset, h - inset - 54);
      ctx.font = '10px "Trebuchet MS", sans-serif';
      ctx.fillStyle = 'rgba(246,241,226,0.5)';
      ctx.fillText(`${Math.round(state.nearby[0].distance)} m away`, inset, h - inset - 40);
    }

  }
}
