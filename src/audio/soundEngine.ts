import { CHARACTER_MAP } from '../core/constants';
import type { CharacterId, GameEvent } from '../core/types';

const MASTER_VOLUME = 0.35;
const THROTTLE_MS = 40;

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean;
  private readonly lastPlayed = new Map<string, number>();

  constructor(initialMuted: boolean) {
    this.muted = initialMuted;
  }

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : MASTER_VOLUME;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createWhiteNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const t = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(t);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : MASTER_VOLUME, t, 0.015);
    }
  }

  handleEvents(events: readonly GameEvent[]): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    for (const event of events) {
      switch (event.type) {
        case 'HOP':
          this.playHop(event.characterId);
          break;
        case 'HOP_BLOCKED':
          this.playBlocked();
          break;
        case 'COIN_COLLECTED':
          this.playCoin();
          break;
        case 'TRAIN_WARNING':
          this.playTrainBell();
          break;
        case 'TRAIN_PASS':
          this.playTrainPass();
          break;
        case 'CHARACTER_UNLOCKED':
          this.playUnlock();
          break;
        case 'PLAYER_DIED':
          if (event.reason === 'HIT_VEHICLE' || event.reason === 'HIT_TRAIN') this.playCrash();
          else if (event.reason === 'DROWN') this.playSplash();
          else if (event.reason === 'SWEPT_OFF') this.playWhoosh();
          else if (event.reason === 'EAGLE') this.playEagle();
          break;
      }
    }
  }

  private canPlay(key: string): boolean {
    const now = performance.now();
    const prev = this.lastPlayed.get(key) ?? -Infinity;
    if (now - prev < THROTTLE_MS) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  private playHop(characterId: CharacterId): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('HOP')) return;
    const spec = CHARACTER_MAP[characterId];
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = spec.hopWave;
    osc.frequency.setValueAtTime(spec.hopStartHz, t);
    osc.frequency.exponentialRampToValueAtTime(spec.hopEndHz, t + 0.07);
    gain.gain.setValueAtTime(0.45, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    osc.connect(gain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  private playBlocked(): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('HOP_BLOCKED')) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(85, t + 0.045);
    gain.gain.setValueAtTime(0.3, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(gain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  private playCoin(): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('COIN')) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(988, t);
    osc.frequency.setValueAtTime(1319, t + 0.06);
    gain.gain.setValueAtTime(0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  private playCrash(): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('CRASH')) return;
    const t = this.ctx.currentTime;

    // Low sawtooth impact drop
    const osc = this.ctx.createOscillator();
    const gOsc = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.24);
    gOsc.gain.setValueAtTime(0.65, t);
    gOsc.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(gOsc).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.25);

    // Short vehicle horn accent
    const horn = this.ctx.createOscillator();
    const gHorn = this.ctx.createGain();
    horn.type = 'square';
    horn.frequency.setValueAtTime(392, t);
    gHorn.gain.setValueAtTime(0.22, t);
    gHorn.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    horn.connect(gHorn).connect(this.masterGain);
    horn.start(t);
    horn.stop(t + 0.15);

    // Filtered white noise crash burst
    this.playFilteredNoise(t, 0.22, 'lowpass', 900, 200, 0.55);
  }

  private playSplash(): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('SPLASH')) return;
    this.playFilteredNoise(this.ctx.currentTime, 0.22, 'bandpass', 1200, 300, 0.6);
  }

  private playWhoosh(): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('WHOOSH')) return;
    this.playFilteredNoise(this.ctx.currentTime, 0.2, 'bandpass', 900, 220, 0.45);
  }

  private playTrainBell(): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('TRAIN_BELL')) return;
    const baseT = this.ctx.currentTime;
    for (let i = 0; i < 4; i += 1) {
      const start = baseT + i * 0.25;
      for (const freq of [880, 1320]) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.18, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
        osc.connect(gain).connect(this.masterGain);
        osc.start(start);
        osc.stop(start + 0.19);
      }
    }
  }

  private playTrainPass(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || !this.canPlay('TRAIN_PASS')) return;
    const startTime = this.ctx.currentTime;
    const duration = 0.65;
    const peakTime = startTime + duration * 0.45;
    const endTime = startTime + duration;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(260, startTime);
    filter.frequency.exponentialRampToValueAtTime(1100, peakTime);
    filter.frequency.exponentialRampToValueAtTime(240, endTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.08, startTime);
    gain.gain.linearRampToValueAtTime(0.5, peakTime);
    gain.gain.exponentialRampToValueAtTime(0.001, endTime);

    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(startTime);
    src.stop(endTime + 0.02);
  }

  private playEagle(): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('EAGLE')) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1400, t);
    osc.frequency.exponentialRampToValueAtTime(550, t + 0.3);
    gain.gain.setValueAtTime(0.45, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.31);
    osc.connect(gain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  private playUnlock(): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('UNLOCK')) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const baseT = this.ctx.currentTime;
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = baseT + idx * 0.08;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.42, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain).connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  private playFilteredNoise(
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    startFreq: number,
    endFreq: number,
    volume: number,
  ): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(startFreq, startTime);
    filter.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }

  private createWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }
}
