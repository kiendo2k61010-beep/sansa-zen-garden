import { synthesizeChant } from './chant';

export type AudioBus = 'ambience' | 'chant' | 'effects' | 'music';
export type ChantMode = 'off' | 'private' | 'community';
type MixSetting = { level: number; muted: boolean };
export const audioBuses: AudioBus[] = ['ambience', 'chant', 'effects', 'music'];
const clamp = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);
export class TempleAudio {
  context: AudioContext | null = null;
  master: GainNode | null = null;
  muted = true;
  volume = 0.45;
  channels: Record<string, boolean> = { wind: true, birds: true, bell: true, wood: false, music: false };
  mix: Record<AudioBus, MixSetting> = {
    ambience: { level: 0.7, muted: false },
    chant: { level: 0.8, muted: false },
    effects: { level: 0.8, muted: false },
    music: { level: 0.65, muted: false },
  };
  background = false;
  chantMode: ChantMode = 'off';
  private buses = new Map<AudioBus, GainNode>();
  private beds = new Map<string, GainNode>();
  private chantBuffer?: AudioBuffer;
  private chantSource?: AudioBufferSourceNode;
  private chantAnchor: number | null = null;
  private sources: AudioScheduledSourceNode[] = [];
  private timers: ReturnType<typeof setInterval>[] = [];
  private location = { bamboo: 0, water: 0, hall: 0, moon: 0 };
  private musicStep = 0;
  private hidden = () => this.apply();
  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem('sansa-audio-v2') || '{}');
      for (const bus of audioBuses)
        if (typeof saved[bus]?.level === 'number')
          this.mix[bus] = { level: clamp(saved[bus].level), muted: saved[bus].muted === true };
      this.background = saved.background === true;
      if (typeof saved.volume === 'number') this.volume = clamp(saved.volume);
      for (const id of Object.keys(this.channels))
        if (typeof saved.channels?.[id] === 'boolean') this.channels[id] = saved.channels[id];
    } catch {
      /* Default mixer remains usable. */
    }
  }
  private save() {
    try {
      localStorage.setItem(
        'sansa-audio-v2',
        JSON.stringify({
          ...this.mix,
          background: this.background,
          volume: this.volume,
          channels: this.channels,
        }),
      );
    } catch {
      /* Storage is optional. */
    }
  }
  private bed(name: string, buffer: AudioBuffer, type: BiquadFilterType, frequency: number) {
    const ctx = this.context!,
      source = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      gain = ctx.createGain();
    gain.gain.value = 0;
    source.buffer = buffer;
    source.loop = true;
    filter.type = type;
    filter.frequency.value = frequency;
    source.connect(filter).connect(gain).connect(this.buses.get('ambience')!);
    source.start();
    this.beds.set(name, gain);
    this.sources.push(source);
  }
  async start() {
    if (!this.context) {
      const ctx = new AudioContext();
      this.context = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(ctx.destination);
      for (const name of audioBuses) {
        const node = ctx.createGain();
        node.connect(this.master);
        this.buses.set(name, node);
      }
      const noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.bed('wind', noise, 'lowpass', 360);
      this.bed('water', noise, 'bandpass', 1500);
      this.bed('bamboo', noise, 'highpass', 2400);
      this.timers.push(
        setInterval(() => {
          if (this.channels.birds && !this.muted) this.bird();
        }, 4200),
        setInterval(() => {
          if (this.channels.wood) this.wood(0.23);
        }, 2600),
        setInterval(() => {
          const gain = this.location.moon || (this.channels.music ? 0.38 : 0);
          if (!gain || this.muted) return;
          const notes = [261.63, 392, 440, 329.63, 293.66, 392, 329.63, 261.63];
          const f = notes[this.musicStep++ % notes.length];
          this.tone(f, 1.25, gain * 0.075, 'sine', 0, undefined, 'music');
          this.tone(f * 2, 0.35, gain * 0.022, 'sine', 0, undefined, 'music');
        }, 580),
      );
      document.addEventListener('visibilitychange', this.hidden);
    }
    this.muted = false;
    this.apply();
    await this.context.resume();
  }
  apply() {
    if (!this.context || !this.master) return;
    const t = this.context.currentTime;
    const active = !this.muted && (this.background || !document.hidden);
    this.master.gain.setTargetAtTime(active ? this.volume : 0, t, 0.06);
    for (const bus of audioBuses)
      this.buses.get(bus)?.gain.setTargetAtTime(this.mix[bus].muted ? 0 : this.mix[bus].level, t, 0.1);
    this.updateBeds();
  }
  private updateBeds() {
    if (!this.context) return;
    const t = this.context.currentTime;
    this.beds
      .get('wind')
      ?.gain.setTargetAtTime(this.channels.wind ? 0.19 - this.location.hall * 0.11 : 0, t, 0.5);
    this.beds.get('water')?.gain.setTargetAtTime(this.location.water * 0.09, t, 0.6);
    this.beds
      .get('bamboo')
      ?.gain.setTargetAtTime(this.location.bamboo * (0.028 + 0.011 * Math.sin(t)), t, 0.4);
  }
  setLocation(bamboo: number, water: number, hall: number, moon: number) {
    this.location = { bamboo, water, hall, moon };
    this.updateBeds();
  }
  setBus(bus: AudioBus, patch: Partial<MixSetting>) {
    this.mix[bus] = { ...this.mix[bus], ...patch, level: clamp(patch.level ?? this.mix[bus].level) };
    this.save();
    this.apply();
  }
  setBackground(enabled: boolean) {
    this.background = enabled;
    this.save();
    this.apply();
  }
  setMuted(muted: boolean) {
    this.muted = muted;
    if (!muted)
      void this.start().catch(() => {
        this.muted = true;
        this.apply();
      });
    else this.apply();
  }
  setVolume(v: number) {
    this.volume = clamp(v);
    this.save();
    this.apply();
  }
  toggle(channel: string) {
    if (!(channel in this.channels)) return;
    this.channels[channel] = !this.channels[channel];
    this.save();
    this.apply();
    if (this.channels[channel]) {
      if (channel === 'bell') this.bell();
      if (channel === 'birds') this.bird();
      if (channel === 'wood') this.wood();
    }
  }
  setChant(mode: ChantMode, referenceMs: number | null, syncedNow = Date.now()) {
    const previous = this.chantMode;
    this.chantMode = mode;
    if (mode === 'off' || referenceMs === null || !this.context) {
      this.stopChant();
      return;
    }
    if (this.chantSource && mode === previous && (mode === 'private' || this.chantAnchor === referenceMs))
      return;
    this.stopChant();
    this.chantAnchor = referenceMs;
    const ctx = this.context;
    const buffer = (this.chantBuffer ??= synthesizeChant(ctx));
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(this.buses.get('chant')!);
    source.start(
      0,
      mode === 'community'
        ? ((((syncedNow - referenceMs) / 1000) % buffer.duration) + buffer.duration) % buffer.duration
        : 0,
    );
    this.chantSource = source;
  }
  private stopChant() {
    if (this.chantSource) {
      this.chantSource.stop();
      this.chantSource.disconnect();
      this.chantSource = undefined;
    }
    this.chantAnchor = null;
  }
  private tone(
    f: number,
    duration: number,
    volume: number,
    type: OscillatorType = 'sine',
    delay = 0,
    endFreq?: number,
    bus: AudioBus = 'effects',
  ) {
    if (!this.context || !this.master || this.muted || volume <= 0) return;
    const ctx = this.context,
      t = ctx.currentTime + delay,
      osc = ctx.createOscillator(),
      gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + duration);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(this.buses.get(bus)!);
    osc.start(t);
    osc.stop(t + duration + 0.02);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }
  bell(volume = 1) {
    [146.83, 292, 405, 575, 744, 895].forEach((f, i) =>
      this.tone(f, 6 - i * 0.65, (0.14 * clamp(volume)) / (i + 1)),
    );
  }
  wood(volume = 1) {
    this.tone(600, 0.14, 0.13 * clamp(volume), 'sine', 0, 290);
    this.tone(890, 0.08, 0.05 * clamp(volume));
  }
  step() {
    this.tone(114, 0.07, 0.022, 'triangle', 0, 56);
  }
  bead() {
    this.tone(780, 0.08, 0.08, 'sine', 0, 390);
  }
  complete() {
    [392, 493.88, 587.33, 783.99].forEach((f, i) => this.tone(f, 2, 0.08, 'sine', i * 0.16));
  }
  bird() {
    for (let i = 0; i < 3; i++)
      this.tone(1900 + Math.random() * 350, 0.15, 0.026, 'sine', i * 0.19, 2900, 'ambience');
  }
  dispose() {
    document.removeEventListener('visibilitychange', this.hidden);
    this.stopChant();
    this.timers.forEach(clearInterval);
    this.sources.forEach((s) => {
      s.stop();
      s.disconnect();
    });
    void this.context?.close();
    this.context = null;
    this.buses.clear();
    this.beds.clear();
    this.sources = [];
    this.timers = [];
  }
}
