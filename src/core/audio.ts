import type { Scales, Zone } from '../data/types';
import { Rng } from './rng';
import { clamp } from '../util/math';

interface Voice {
  oscillator: OscillatorNode;
  gain: GainNode;
}

type SampleKey = 'ocean' | 'gurgle' | 'bubble' | 'plop' | 'swirl';

const SAMPLE_FILES: Record<SampleKey, string> = {
  ocean: 'ocean-waves-loop.wav',
  gurgle: 'bubble-gurgle.wav',
  bubble: 'water-bubble-36.mp3',
  plop: 'water-plop-01.mp3',
  swirl: 'water-swirl-36.mp3',
};

/** Per-sample retrigger throttle (ms) — gameplay can spam eat/bubble/ability. */
const SAMPLE_THROTTLE_MS = 150;

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private lastBoostWhooshAt = 0;
  private lastLowOxygenAt = 0;
  private music: GainNode | null = null;
  private sfx: GainNode | null = null;
  private wet: GainNode | null = null;
  private wash: GainNode | null = null;
  private washOsc: AudioBufferSourceNode | null = null;
  private voices = new Set<Voice>();
  private nextBeatTime = 0;
  private beat = 0;
  private zone: Zone = 'reef';
  private muted = false;
  private paused = false;
  private intensity = 1;
  private volumeMaster = 1;
  private volumeMusic = 1;
  private volumeSfx = 1;
  private rng = new Rng(4242);
  private started = false;
  sfxCount = 0;
  // CC0 sample layer (see loadSamples). All optional: synth works without them.
  private samples = new Map<SampleKey, AudioBuffer>();
  private samplesRequested = false;
  private sampleWarned = new Set<string>();
  private sampleLastPlayedAt = new Map<SampleKey, number>();
  private oceanSource: AudioBufferSourceNode | null = null;
  private oceanGain: GainNode | null = null;
  private nextGurgleAt = 0;

  constructor(private scales: Scales) {}

  get isReady(): boolean {
    return this.started;
  }

  start(): void {
    if (this.started) return;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.started = true;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55 * this.volumeMaster;
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -3;
    this.limiter.knee.value = 18;
    this.limiter.ratio.value = 12;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.25;
    this.master.connect(this.limiter);
    this.limiter.connect(ctx.destination);

    const convolver = ctx.createConvolver();
    const length = Math.floor(ctx.sampleRate * 1.8);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel += 1) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i += 1) {
        const decay = Math.pow(1 - i / length, 2.8);
        data[i] = (this.rng.next() * 2 - 1) * decay * 0.5;
      }
    }
    convolver.buffer = impulse;
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.32 * this.volumeMaster * Math.max(this.volumeMusic, this.volumeSfx);
    this.wet.connect(convolver);
    convolver.connect(this.master);

    this.music = ctx.createGain();
    this.music.gain.value = 0.5 * this.volumeMusic;
    this.music.connect(this.master);
    this.music.connect(this.wet);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.7 * this.volumeSfx;
    this.sfx.connect(this.master);
    this.sfx.connect(this.wet);

    const noiseLength = Math.floor(ctx.sampleRate * 3);
    const noise = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < noiseLength; i += 1) {
      brown = (brown + (this.rng.next() * 2 - 1) * 0.02) * 0.996;
      data[i] = clamp(brown * 2.4, -1, 1);
    }
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    this.wash = ctx.createGain();
    this.wash.gain.value = 0.12 * this.volumeMaster * Math.max(0.35, this.volumeMusic);
    source.connect(filter);
    filter.connect(this.wash);
    this.wash.connect(this.master);
    source.start();
    this.washOsc = source;

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.05;
    lfo.connect(lfoGain);
    lfoGain.connect(this.wash.gain);
    lfo.start();
    this.voices.add({ oscillator: lfo, gain: lfoGain });

    this.nextBeatTime = ctx.currentTime + 0.12;
    // Fetch/decode samples only on this resume path (start() is called from a
    // user gesture), never at construction/import time — autoplay policies.
    void ctx
      .resume()
      .then(() => this.loadSamples())
      .catch(() => undefined);
  }

  /**
   * Lazy one-shot load of the CC0 recordings in public/assets/audio/.
   * Any fetch/decode failure warns once per file and leaves the synth-only
   * soundscape untouched; this never throws into callers.
   */
  private loadSamples(): void {
    if (this.samplesRequested) return;
    const ctx = this.ctx;
    if (!ctx || !this.music) {
      this.samplesRequested = false;
      return;
    }
    this.samplesRequested = true;
    const jobs = (Object.entries(SAMPLE_FILES) as Array<[SampleKey, string]>).map(async ([key, file]) => {
      try {
        const url = `${import.meta.env.BASE_URL}assets/audio/${file}`;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.arrayBuffer();
        const buffer = await ctx.decodeAudioData(data);
        if (this.ctx !== ctx) return; // disposed/restarted while decoding
        this.samples.set(key, buffer);
        if (key === 'ocean') this.startOcean(buffer);
      } catch (e) {
        if (!this.sampleWarned.has(file)) {
          this.sampleWarned.add(file);
          console.warn(`[pelagic-audio] sample unavailable: ${file}`, e);
        }
      }
    });
    void Promise.allSettled(jobs);
  }

  /**
   * Continuous ocean ambience: looped source -> dedicated gain -> the existing
   * music bus. Routing into `music` (rather than a side bus) means
   * setVolumes(music), setIntensity, duck() and the setPaused duck all apply
   * to the recording exactly as they do to the synth music, and master mute
   * silences it. The synth brown-noise wash keeps running underneath.
   */
  private startOcean(buffer: AudioBuffer): void {
    const ctx = this.ctx;
    if (!ctx || !this.music || this.oceanSource) return;
    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = ctx.createGain();
      // The recording measures only -39.1 dBFS RMS (peak -13.1), so it needs
      // make-up gain. Runtime volume defaults are 1/1/1 (main.ts overwrites
      // the HTML slider presets), so at defaults the chain is oceanGain x
      // music bus 0.5 x master 0.55: gain 3.3 lands the loop at ~-40 dBFS RMS
      // (peak ~-14 dBFS), ~3x the synth wash, with headroom even at threat
      // intensity 1.6 (solo peak <0.4 linear before the wet return).
      // Modulated ±15% by a slow LFO below for a breathing swell.
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(3.3, ctx.currentTime + 2.5);
      source.connect(gain);
      gain.connect(this.music);
      source.start();
      this.oceanSource = source;
      this.oceanGain = gain;

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.5;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);
      lfo.start();
      // Tracked in `voices` so dispose() stops it with the other oscillators.
      this.voices.add({ oscillator: lfo, gain: lfoGain });
    } catch {
      void 0;
    }
  }

  /**
   * One-shot sample layered over (never replacing) the synth voice.
   * No-ops silently if the buffer is not loaded yet/failed, the bus is gone,
   * or this sample was retriggered within SAMPLE_THROTTLE_MS.
   */
  private playSample(key: SampleKey, gainValue: number, playbackRate = 1): void {
    const ctx = this.ctx;
    const buffer = this.samples.get(key);
    if (!ctx || !buffer || !this.sfx) return;
    const now = performance.now();
    const last = this.sampleLastPlayedAt.get(key);
    if (last !== undefined && now - last < SAMPLE_THROTTLE_MS) return;
    this.sampleLastPlayedAt.set(key, now);
    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = playbackRate;
      const gain = ctx.createGain();
      gain.gain.value = gainValue;
      source.connect(gain);
      gain.connect(this.sfx);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      source.start();
    } catch {
      void 0;
    }
  }

  setZone(zone: Zone): void {
    this.zone = zone;
    if (this.wash && this.ctx) {
      const base = zone === 'deep' ? 0.18 : zone === 'polar' ? 0.14 : 0.11;
      this.wash.gain.setTargetAtTime(base * this.volumeMaster * Math.max(0.35, this.volumeMusic), this.ctx.currentTime, 1.2);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.55 * this.volumeMaster, this.ctx.currentTime, 0.15);
    }
  }

  get isMuted(): boolean {
    return this.muted;
  }

  setIntensity(level: number): void {
    this.intensity = Math.max(0.5, Math.min(1.6, level));
    if (this.music && this.ctx && !this.paused) {
      this.music.gain.setTargetAtTime(0.5 * this.intensity * this.volumeMusic, this.ctx.currentTime, 0.5);
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    // Re-arm the gurgle schedule on resume instead of firing one overdue
    // immediately after unpausing.
    if (paused) this.nextGurgleAt = 0;
    if (this.music && this.ctx) {
      this.music.gain.setTargetAtTime(paused ? 0.16 * this.volumeMusic : 0.5 * this.intensity * this.volumeMusic, this.ctx.currentTime, 0.4);
    }
  }

  duck(amount = 0.6, duration = 0.35): void {
    if (!this.music || !this.ctx || this.paused) return;
    const now = this.ctx.currentTime;
    const target = 0.5 * this.intensity * this.volumeMusic;
    this.music.gain.cancelScheduledValues(now);
    this.music.gain.setTargetAtTime(target * amount, now, 0.04);
    this.music.gain.setTargetAtTime(target, now + duration, 0.25);
  }

  setVolumes(master: number, music: number, sfx: number): void {
    this.volumeMaster = clamp(master, 0, 1);
    this.volumeMusic = clamp(music, 0, 1);
    this.volumeSfx = clamp(sfx, 0, 1);
    if (!this.ctx) return;
    this.master?.gain.setTargetAtTime(this.muted ? 0 : 0.55 * this.volumeMaster, this.ctx.currentTime, 0.08);
    if (!this.paused) this.music?.gain.setTargetAtTime(0.5 * this.intensity * this.volumeMusic, this.ctx.currentTime, 0.08);
    this.sfx?.gain.setTargetAtTime(0.7 * this.volumeSfx, this.ctx.currentTime, 0.08);
    this.wet?.gain.setTargetAtTime(0.32 * this.volumeMaster * Math.max(this.volumeMusic, this.volumeSfx), this.ctx.currentTime, 0.08);
    this.wash?.gain.setTargetAtTime(0.12 * this.volumeMaster * Math.max(0.35, this.volumeMusic), this.ctx.currentTime, 0.08);
  }

  private tone(freq: number, duration: number, type: OscillatorType, gain: number, slide = 0, delay = 0, destination?: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx || !destination) return;
    const at = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(20, freq), at);
    if (slide !== 0) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), at + duration);
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + Math.min(0.08, duration * 0.3));
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    oscillator.connect(envelope);
    envelope.connect(destination);
    oscillator.start(at);
    oscillator.stop(at + duration + 0.05);
    const voice: Voice = { oscillator, gain: envelope };
    this.voices.add(voice);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
      this.voices.delete(voice);
    };
  }

  private noiseBurst(duration: number, gain: number, frequency: number, delay = 0, destination?: AudioNode): void {
    const ctx = this.ctx;
    const output = destination ?? this.sfx;
    if (!ctx || !output) return;
    const length = Math.max(64, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = this.rng.next() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 1.4;
    const envelope = ctx.createGain();
    const at = ctx.currentTime + delay;
    envelope.gain.setValueAtTime(gain, at);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(output);
    source.start(at);
    source.stop(at + duration + 0.02);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
  }

  update(): void {
    const ctx = this.ctx;
    if (!ctx || !this.music || this.paused) return;
    // Backstop for a resume() promise that never settles under autoplay
    // policy: a 'running' state proves the gesture-path resume happened.
    if (ctx.state === 'running') this.loadSamples();
    // Occasional bubble-gurgle texture, scheduled from this existing tick
    // (no setInterval to leak; dispose() needs no timer teardown). Reached
    // only while playing and not paused. First/second+ ones land 20-45s out.
    if (this.samples.has('gurgle')) {
      if (this.nextGurgleAt === 0) {
        this.nextGurgleAt = ctx.currentTime + 20 + Math.random() * 25;
      } else if (ctx.currentTime >= this.nextGurgleAt) {
        // Gurgle measures -35.6 dBFS RMS; 1.6 into the sfx bus (x0.7 x master
        // 0.55 at the 1/1/1 runtime defaults) makes it a soft audible texture
        // at ~-40 dBFS RMS (was 0.15 = ~-60 dBFS, effectively inaudible).
        this.playSample('gurgle', 1.6, 0.95 + Math.random() * 0.1);
        this.nextGurgleAt = ctx.currentTime + 20 + Math.random() * 25;
      }
    }
    const bpm = this.scales.bpm[this.zone];
    const step = 60 / bpm / 2;
    if (this.nextBeatTime < ctx.currentTime) this.nextBeatTime = ctx.currentTime + 0.02;
    while (this.nextBeatTime < ctx.currentTime + 0.35) {
      this.scheduleBeat(this.beat, this.nextBeatTime);
      this.nextBeatTime += step;
      this.beat = (this.beat + 1) % 32;
    }
  }

  private scheduleBeat(beat: number, at: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.music) return;
    const scale = this.zone === 'deep' ? this.scales.minorPentatonic : this.zone === 'polar' ? this.scales.lydian : this.scales.pentatonic;
    const root = this.scales.roots[this.zone];
    const delay = Math.max(0, at - ctx.currentTime);
    const degree = scale[Math.floor(beat / 2) % scale.length];
    const octave = beat % 8 === 0 ? 0.5 : 1;

    if (beat % 8 === 0) {
      const chord = [0, 2, 4].map((index) => scale[index % scale.length]);
      for (const interval of chord) {
        this.tone(root * octave * Math.pow(2, interval / 12), 2.8, 'sine', 0.022, 0, delay, this.music);
      }
    }
    if (beat % 4 === 0) {
      this.tone(root * 0.25 * Math.pow(2, degree / 12), 1.1, 'triangle', 0.07, 0, delay, this.music);
    }
    if (beat % 2 === 0 && this.rng.chance(0.62)) {
      const note = root * 2 * Math.pow(2, degree / 12);
      this.tone(note, 0.42, 'sine', 0.045, note * 0.004, delay, this.music);
      this.tone(note * 2.01, 0.2, 'sine', 0.012, 0, delay, this.music);
    }
    if (beat % 16 === 12 && this.rng.chance(0.5)) {
      this.tone(root * 4 * Math.pow(2, degree / 12), 0.7, 'triangle', 0.02, 0, delay, this.music);
    }
    if (beat % 8 === 4) {
      const chord = [0, 3, 7].map((index) => scale[index % scale.length]);
      for (const [index, interval] of chord.entries()) {
        this.tone(root * 1.5 * Math.pow(2, interval / 12), 1.6, 'sine', 0.014 * this.intensity, index * 0.012, delay, this.music);
      }
    }
    if (beat % 3 === 1 && this.rng.chance(0.28 * this.intensity)) {
      const counter = scale[(Math.floor(beat / 3) + 2) % scale.length];
      this.tone(root * 1.5 * Math.pow(2, counter / 12), 0.9, 'triangle', 0.02 * this.intensity, -root * 0.01, delay, this.music);
    }
    if (this.intensity > 1.05 && beat % 2 === 1) {
      this.noiseBurst(0.055, 0.006 * this.intensity, this.zone === 'deep' ? 900 : 1800, delay, this.music);
    }
    if (beat >= 16 && beat % 8 === 2 && this.rng.chance(0.35 * this.intensity)) {
      this.tone(root * 6 * Math.pow(2, degree / 12), 0.35, 'sine', 0.012 * this.intensity, 0, delay, this.music);
    }
  }

  bubble(): void {
    this.sfxCount += 1;
    if (!this.sfx || !this.ctx) return;
    const base = 260 + this.rng.range(-60, 140);
    this.tone(base, 0.16, 'sine', 0.06, base * 1.7, 0, this.sfx);
    this.playSample('bubble', 0.35, 0.95 + Math.random() * 0.1);
  }

  eat(): void {
    this.sfxCount += 1;
    if (!this.sfx) return;
    this.noiseBurst(0.09, 0.12, 880);
    this.tone(320, 0.18, 'triangle', 0.08, -140, 0.02, this.sfx);
    this.playSample('plop', 0.5, 0.9 + Math.random() * 0.2);
  }

  ability(kind: string): void {
    this.sfxCount += 1;
    if (!this.sfx) return;
    this.playSample('swirl', 0.35, 0.95 + Math.random() * 0.1);
    const base = kind === 'shock' ? 160 : kind === 'glow' ? 520 : kind === 'sonar' ? 380 : 240;
    for (let i = 0; i < 4; i += 1) {
      this.tone(base * Math.pow(1.26, i), 0.5 + i * 0.1, i % 2 === 0 ? 'sine' : 'triangle', 0.045, base * 0.18, i * 0.055, this.sfx);
    }
  }

  discover(): void {
    this.sfxCount += 1;
    this.duck(0.7, 0.3);
    if (!this.sfx) return;
    for (const [index, interval] of [0, 4, 7, 12].entries()) {
      this.tone(523.25 * Math.pow(2, interval / 12), 0.9, 'sine', 0.05, 0, index * 0.09, this.sfx);
    }
  }

  danger(): void {
    this.sfxCount += 1;
    this.duck(0.55, 0.45);
    if (!this.sfx) return;
    this.tone(110, 0.45, 'sawtooth', 0.035, -35, 0, this.sfx);
  }

  ui(): void {
    this.sfxCount += 1;
    if (!this.sfx) return;
    this.tone(660, 0.12, 'sine', 0.05, 120, 0, this.sfx);
  }

  boostWhoosh(): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfx) return;
    const now = performance.now();
    if (now - this.lastBoostWhooshAt < 150) return;
    this.lastBoostWhooshAt = now;
    this.sfxCount += 1;
    try {
      if (!this.noiseBuffer) {
        const length = Math.floor(ctx.sampleRate * 0.5);
        this.noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < length; i += 1) data[i] = this.rng.next() * 2 - 1;
      }
      const at = ctx.currentTime;
      const source = ctx.createBufferSource();
      source.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.4;
      filter.frequency.setValueAtTime(400, at);
      filter.frequency.exponentialRampToValueAtTime(1200, at + 0.22);
      const envelope = ctx.createGain();
      envelope.gain.setValueAtTime(0.0001, at);
      envelope.gain.exponentialRampToValueAtTime(0.14, at + 0.11);
      envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
      source.connect(filter);
      filter.connect(envelope);
      envelope.connect(this.sfx);
      source.onended = () => {
        source.disconnect();
        filter.disconnect();
        envelope.disconnect();
      };
      source.start(at);
      source.stop(at + 0.24);
    } catch {
      void 0;
    }
  }

  lowOxygen(): void {
    if (!this.ctx || !this.sfx) return;
    const now = performance.now();
    if (now - this.lastLowOxygenAt < 3500) return;
    this.lastLowOxygenAt = now;
    this.sfxCount += 1;
    this.tone(220, 0.12, 'sine', 0.05, 0, 0, this.sfx);
    this.tone(196, 0.12, 'sine', 0.05, 0, 0.18, this.sfx);
  }

  dispose(): void {
    for (const voice of this.voices) {
      try {
        voice.oscillator.stop();
      } catch {
        void 0;
      }
      voice.oscillator.disconnect();
      voice.gain.disconnect();
    }
    this.voices.clear();
    try {
      this.washOsc?.stop();
    } catch {
      void 0;
    }
    this.washOsc?.disconnect();
    try {
      this.oceanSource?.stop();
    } catch {
      void 0;
    }
    this.oceanSource?.disconnect();
    this.oceanGain?.disconnect();
    this.oceanSource = null;
    this.oceanGain = null;
    this.samples.clear();
    this.sampleLastPlayedAt.clear();
    this.samplesRequested = false;
    this.nextGurgleAt = 0;
    void this.ctx?.close();
    this.ctx = null;
    this.limiter?.disconnect();
    this.limiter = null;
    this.noiseBuffer = null;
    this.lastBoostWhooshAt = 0;
    this.lastLowOxygenAt = 0;
    this.master = null;
    this.music = null;
    this.sfx = null;
    this.wet = null;
    this.wash = null;
    this.started = false;
  }
}
