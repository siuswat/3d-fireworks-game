import type { PyroSoundEvent, Vec3 } from '../types/fireworks';
import { computeAudioDelaySec } from '../sim/ballistics';

export type { PyroSoundEvent };

const MAX_VOICES = 24;

export class PyroAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private whiteNoise: AudioBuffer | null = null;
  private pinkNoise: AudioBuffer | null = null;
  private muted = false;
  private volume = 0.85;
  private activeVoices = 0;
  private readonly activeSources = new Set<AudioScheduledSourceNode>();

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      this.ctx = new AudioCtor();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this.whiteNoise = this.buildNoiseBuffer(2.0, false);
      this.pinkNoise = this.buildNoiseBuffer(2.0, true);
    }
    if (this.ctx.state !== 'running') {
      void this.ctx.resume();
    }
  }

  private buildNoiseBuffer(seconds: number, pink: boolean): AudioBuffer | null {
    if (!this.ctx) return null;
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      if (pink) {
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
      } else {
        data[i] = white;
      }
    }
    return buffer;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setVolume(vol01: number): void {
    this.volume = Math.max(0, Math.min(1, vol01));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  play(evt: PyroSoundEvent, listenerPos: Vec3, listenerRight: Vec3): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    if (this.activeVoices >= MAX_VOICES) return;

    const dx = evt.pos.x - listenerPos.x;
    const dy = evt.pos.y - listenerPos.y;
    const dz = evt.pos.z - listenerPos.z;
    const dist = Math.max(1, Math.hypot(dx, dy, dz));
    const pan = Math.max(-0.88, Math.min(0.88, (dx * listenerRight.x + dy * listenerRight.y + dz * listenerRight.z) / dist));
    const atten = Math.max(0.2, Math.min(1.0, 26 / (dist + 16)));
    const gainVal = (evt.gain ?? 0.8) * atten;

    const delayable = evt.kind === 'burstBoom' || evt.kind === 'crackle' || evt.kind === 'mineBlast';
    const startTime = this.ctx.currentTime + (delayable ? computeAudioDelaySec(evt.pos, listenerPos) : 0.005);

    this.activeVoices++;
    const releaseVoice = (durSec: number) => {
      window.setTimeout(() => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
      }, Math.ceil((durSec + 0.5) * 1000));
    };

    const panner = this.ctx.createStereoPanner();
    panner.pan.setValueAtTime(pan, startTime);
    panner.connect(this.masterGain);

    switch (evt.kind) {
      case 'place': {
        this.playTone(startTime, panner, 165, 68, 0.08, gainVal * 0.35, 'triangle');
        releaseVoice(0.12);
        break;
      }
      case 'ignite': {
        this.playNoise(startTime, panner, 0.25, 2200, 'bandpass', gainVal * 0.35, false, 1.8);
        releaseVoice(0.28);
        break;
      }
      case 'fuseSizzle': {
        this.playNoise(startTime, panner, 0.14, 4800, 'highpass', gainVal * 0.14, false, 1.0);
        releaseVoice(0.16);
        break;
      }
      case 'mortarThump': {
        const pitch = evt.pitch ?? 1.0;
        this.playTone(startTime, panner, 145 * pitch, 36, 0.22, gainVal * 0.65, 'sine');
        this.playNoise(startTime, panner, 0.16, 480, 'lowpass', gainVal * 0.45, true, 0.8);
        releaseVoice(0.26);
        break;
      }
      case 'mineBlast': {
        this.playTone(startTime, panner, 120, 28, 0.36, gainVal * 0.85, 'sine');
        this.playNoise(startTime, panner, 0.65, 1100, 'lowpass', gainVal * 0.72, true, 0.7);
        releaseVoice(0.7);
        break;
      }
      case 'burstBoom': {
        const pitch = evt.pitch ?? 1.0;
        this.playTone(startTime, panner, 110 * pitch, 24, 0.48, gainVal * 0.8, 'sine');
        this.playNoise(startTime, panner, 1.15, 920 * pitch, 'lowpass', gainVal * 0.78, true, 0.6);
        releaseVoice(1.2);
        break;
      }
      case 'rocketWhistle': {
        const dur = evt.durationSec ?? 1.1;
        this.playTone(startTime, panner, 1150, 2450, dur, gainVal * 0.15, 'sine');
        this.playNoise(startTime, panner, dur, 1800, 'bandpass', gainVal * 0.25, false, 2.2);
        releaseVoice(dur);
        break;
      }
      case 'saturnWhistle': {
        const dur = evt.durationSec ?? 0.6;
        const p = evt.pitch ?? 1.0;
        this.playTone(startTime, panner, 1400 * p, 3100 * p, dur, gainVal * 0.12, 'sawtooth');
        this.playNoise(startTime, panner, dur, 2600, 'bandpass', gainVal * 0.18, false, 2.6);
        releaseVoice(dur);
        break;
      }
      case 'firecrackerSnap': {
        const p = evt.pitch ?? 1.0;
        this.playNoise(startTime, panner, 0.085, 2200 * p, 'bandpass', gainVal * 0.72, false, 0.9);
        this.playTone(startTime, panner, 260 * p, 62, 0.07, gainVal * 0.45, 'triangle');
        releaseVoice(0.12);
        break;
      }
      case 'crackle': {
        this.playNoise(startTime, panner, 0.12, 3400, 'bandpass', gainVal * 0.34, false, 1.5);
        releaseVoice(0.15);
        break;
      }
      case 'fountainLoop': {
        const dur = evt.durationSec ?? 7.5;
        this.playNoise(startTime, panner, dur, 1500, 'bandpass', gainVal * 0.22, true, 0.9, true);
        releaseVoice(dur);
        break;
      }
      case 'wheelSpin': {
        const dur = evt.durationSec ?? 5.0;
        this.playNoise(startTime, panner, dur, 2100, 'bandpass', gainVal * 0.18, false, 2.4, true);
        releaseVoice(dur);
        break;
      }
      case 'strobePulse': {
        this.playNoise(startTime, panner, 0.06, 4200, 'highpass', gainVal * 0.22, false, 1.2);
        releaseVoice(0.08);
        break;
      }
    }
  }

  private playTone(
    startTime: number,
    dest: AudioNode,
    fStart: number,
    fEnd: number,
    dur: number,
    peakGain: number,
    type: OscillatorType,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, fStart), startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), startTime + dur);

    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(Math.max(0.001, peakGain), startTime + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(g);
    g.connect(dest);
    this.activeSources.add(osc);
    osc.onended = () => {
      this.activeSources.delete(osc);
    };
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  private playNoise(
    startTime: number,
    dest: AudioNode,
    dur: number,
    cutoffHz: number,
    filterType: BiquadFilterType,
    peakGain: number,
    usePink: boolean,
    q = 1.0,
    loop = false,
  ): void {
    if (!this.ctx) return;
    const buf = usePink ? this.pinkNoise : this.whiteNoise;
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = loop;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(80, cutoffHz), startTime);
    filter.Q.setValueAtTime(q, startTime);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, startTime);
    const attack = loop ? Math.min(0.25, dur * 0.15) : 0.008;
    g.gain.linearRampToValueAtTime(Math.max(0.001, peakGain), startTime + attack);
    if (loop) {
      g.gain.setValueAtTime(Math.max(0.001, peakGain), startTime + Math.max(attack, dur - 0.5));
    }
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    this.activeSources.add(src);
    src.onended = () => {
      this.activeSources.delete(src);
    };
    src.start(startTime);
    src.stop(startTime + dur + 0.02);
  }

  stopAll(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeSources.clear();
    this.activeVoices = 0;
  }

  dispose(): void {
    this.stopAll();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
