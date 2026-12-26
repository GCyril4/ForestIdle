/** Sons entièrement synthétisés (Web Audio) : aucun fichier, donc rien à télécharger. */
export type SoundName =
  | 'chop' | 'crit' | 'fall' | 'tend' | 'saw' | 'sell' | 'buy' | 'upgrade' | 'zone' | 'error'
  | 'goal' | 'achievement' | 'bonus' | 'take' | 'prestige' | 'open' | 'close';

const PENTATONIC = [0, 2, 4, 7, 9];
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private effects!: GainNode;
  private ambience!: GainNode;
  private noise!: AudioBuffer;
  private wind!: BiquadFilterNode;
  private timer = 0;
  private nextNote = 0; private beat = 0;
  private nextBird = 0;
  private last = new Map<SoundName, number>();
  private combo = 0; private comboAt = 0;
  private muted = false; private effectsLevel = 0.8; private ambienceLevel = 0.6;
  /** De 0 (jour) à 1 (nuit) : change les oiseaux en grillons. */
  night = 0;

  /** À appeler depuis un geste de l'utilisateur (exigence des navigateurs). */
  unlock(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) this.wake(); return; }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = (this.ctx = new Ctx());
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14; limiter.ratio.value = 6;
    limiter.connect(ctx.destination);
    this.master = ctx.createGain(); this.master.connect(limiter);
    this.effects = ctx.createGain(); this.effects.connect(this.master);
    this.ambience = ctx.createGain(); this.ambience.connect(this.master);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.startWind();
    this.apply();
    this.nextNote = ctx.currentTime + 1.5;
    this.nextBird = ctx.currentTime + 2;
    this.timer = window.setInterval(() => this.schedule(), 250);
  }

  configure(muted: boolean, effects: number, ambience: number): void {
    this.muted = muted; this.effectsLevel = effects; this.ambienceLevel = ambience;
    this.apply();
  }
  private apply(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, t, 0.03);
    this.effects.gain.setTargetAtTime(this.effectsLevel, t, 0.03);
    this.ambience.gain.setTargetAtTime(this.ambienceLevel * 0.7, t, 0.2);
  }
  // Le navigateur peut refuser (page quittée, onglet caché) : sans gravité, on réessaie au prochain geste.
  private wake(): void { this.ctx?.resume().catch(() => {}); }
  pause(): void { this.ctx?.suspend().catch(() => {}); }
  resume(): void { this.wake(); }
  dispose(): void { clearInterval(this.timer); this.ctx?.close().catch(() => {}); }

  /* ------------------------------------------------------------ Briques */

  private tone(freq: number, dur: number, o: { type?: OscillatorType; gain?: number; to?: number; delay?: number; attack?: number; out?: AudioNode } = {}): void {
    const ctx = this.ctx!, t = ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.gain ?? 0.2, t + (o.attack ?? 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(o.out ?? this.effects);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  private burst(freq: number, dur: number, o: { q?: number; gain?: number; to?: number; delay?: number; type?: BiquadFilterType; attack?: number } = {}): void {
    const ctx = this.ctx!, t = ctx.currentTime + (o.delay ?? 0);
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.noise;
    f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 1;
    f.frequency.setValueAtTime(freq, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.gain ?? 0.3, t + (o.attack ?? 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.effects);
    src.start(t, Math.random() * 1.5, dur + 0.05);
  }
  private marimba(note: number, delay = 0, gain = 0.2): void {
    this.tone(midi(note), 0.42, { delay, gain });
    this.tone(midi(note) * 4, 0.12, { delay, gain: gain * 0.22 });
  }

  /* ------------------------------------------------------------- Effets */

  play(name: SoundName): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.muted || this.effectsLevel <= 0) return;
    const now = ctx.currentTime;
    if (now - (this.last.get(name) ?? -1) < (name === 'chop' ? 0.035 : 0.06)) return;
    this.last.set(name, now);
    const r = 0.92 + Math.random() * 0.16;
    switch (name) {
      case 'chop': {
        // La note monte un peu quand les coups s'enchaînent.
        this.combo = now - this.comboAt < 0.6 ? Math.min(12, this.combo + 1) : 0;
        this.comboAt = now;
        const lift = 1 + this.combo * 0.018;
        this.burst(1500 * r * lift, 0.07, { q: 1.4, gain: 0.5 });
        this.burst(420 * r, 0.1, { q: 2.5, gain: 0.55 });
        this.tone(190 * r * lift, 0.11, { type: 'triangle', gain: 0.34, to: 85 });
        break;
      }
      case 'crit':
        this.burst(2100, 0.12, { q: 1, gain: 0.6 });
        this.tone(220, 0.16, { type: 'triangle', gain: 0.4, to: 80 });
        this.marimba(84, 0.02, 0.14); this.marimba(91, 0.08, 0.12);
        break;
      // Craquement, souffle des feuilles, puis impact au moment où l'arbre touche le sol.
      case 'fall':
        for (let i = 0; i < 5; i++) this.burst(700 + Math.random() * 900, 0.05, { delay: i * 0.07 + Math.random() * 0.03, q: 4, gain: 0.22 });
        this.burst(900, 0.7, { delay: 0.2, to: 300, gain: 0.12, q: 0.7, attack: 0.35 });
        this.burst(180, 0.34, { delay: 0.82, type: 'lowpass', gain: 0.9 });
        this.tone(95, 0.3, { delay: 0.82, gain: 0.5, to: 42 });
        this.burst(3200, 0.45, { delay: 0.84, gain: 0.07, q: 0.6 });
        break;
      case 'tend': this.tone(700 * r, 0.09, { gain: 0.13, to: 1250 }); this.burst(4200, 0.09, { gain: 0.08 }); break;
      case 'saw':
        this.burst(2400, 0.3, { q: 5, gain: 0.4, to: 3300, attack: 0.03 });
        this.tone(170, 0.28, { type: 'sawtooth', gain: 0.1, to: 230 });
        this.burst(500, 0.08, { delay: 0.28, q: 2, gain: 0.4 });
        break;
      case 'sell': [0, 0.055, 0.11].forEach((d, i) => this.tone([1318, 1760, 2093][i]!, 0.2, { type: 'triangle', delay: d, gain: 0.12 })); this.burst(6500, 0.05, { gain: 0.07 }); break;
      case 'buy': this.marimba(67, 0, 0.22); this.marimba(74, 0.07, 0.2); this.burst(700, 0.05, { q: 3, gain: 0.3 }); break;
      case 'upgrade': [62, 69, 74, 78].forEach((n, i) => this.marimba(n, i * 0.065, 0.19)); break;
      case 'zone': [60, 64, 67, 72, 76, 79].forEach((n, i) => this.marimba(n, i * 0.09, 0.2)); this.burst(500, 1.1, { gain: 0.12, to: 2600, q: 0.7, attack: 0.5 }); break;
      case 'error': this.tone(170, 0.13, { type: 'triangle', gain: 0.18, to: 120 }); break;
      case 'goal': [72, 76, 79].forEach((n, i) => this.marimba(n, i * 0.08, 0.2)); break;
      case 'achievement': [67, 72, 76, 84].forEach((n, i) => this.marimba(n, i * 0.1, 0.2)); break;
      case 'bonus': [88, 91, 95].forEach((n, i) => this.tone(midi(n), 0.3, { delay: i * 0.09, gain: 0.14 })); break;
      case 'take': [76, 79, 83, 88, 91].forEach((n, i) => this.marimba(n, i * 0.05, 0.18)); break;
      case 'prestige': [55, 62, 67, 71, 74, 79, 83, 86].forEach((n, i) => this.marimba(n, i * 0.13, 0.2)); this.burst(300, 2, { gain: 0.14, to: 3000, q: 0.6, attack: 1 }); break;
      case 'open': this.tone(420, 0.07, { type: 'triangle', gain: 0.1, to: 640 }); this.burst(900, 0.04, { gain: 0.12 }); break;
      case 'close': this.tone(560, 0.07, { type: 'triangle', gain: 0.08, to: 380 }); break;
    }
  }

  /* ----------------------------------------------------------- Ambiance */

  private startWind(): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    this.wind = ctx.createBiquadFilter();
    this.wind.type = 'lowpass'; this.wind.frequency.value = 420;
    const g = ctx.createGain(); g.gain.value = 0.05;
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = 0.09; depth.gain.value = 0.025;
    lfo.connect(depth).connect(g.gain); lfo.start();
    src.connect(this.wind).connect(g).connect(this.ambience);
    src.start();
  }

  private schedule(): void {
    const ctx = this.ctx!;
    if (ctx.state !== 'running' || this.muted || this.ambienceLevel <= 0) { this.nextNote = this.nextBird = ctx.currentTime + 0.5; return; }
    const until = ctx.currentTime + 0.6;
    while (this.nextNote < until) { this.playBeat(this.nextNote - ctx.currentTime); this.nextNote += 0.42; }
    if (this.nextBird < until) {
      if (this.night > 0.5) this.cricket(); else this.bird();
      this.nextBird = ctx.currentTime + (this.night > 0.5 ? 1.6 + Math.random() * 1.6 : 2.5 + Math.random() * 6);
    }
  }

  /** Mélodie calme et sans fin : kalimba pentatonique, avec beaucoup de silences. */
  private playBeat(delay: number): void {
    const b = this.beat++;
    const roots = [50, 47, 43, 45];
    const root = roots[Math.floor(b / 16) % 4]!;
    const phrase = Math.floor(b / 64) % 4;
    if (phrase === 3) return;
    const soft = this.night > 0.5 ? 0.7 : 1;
    if (b % 8 === 0) this.tone(midi(root), 1.9, { delay, gain: 0.075 * soft, attack: 0.03, out: this.ambience });
    if (Math.random() < (b % 2 === 0 ? 0.42 : 0.16)) {
      const n = 62 + PENTATONIC[Math.floor(Math.random() * 5)]! + (Math.random() < 0.35 ? 12 : 0);
      this.tone(midi(n), 1.1, { delay, gain: 0.05 * soft, out: this.ambience });
      this.tone(midi(n) * 2.99, 0.16, { delay, gain: 0.012 * soft, out: this.ambience });
    }
  }
  private bird(): void {
    const base = 2300 + Math.random() * 1700, n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) this.tone(base * (1 + Math.random() * 0.12), 0.08 + Math.random() * 0.07, { delay: i * (0.1 + Math.random() * 0.05), gain: 0.022, to: base * (Math.random() < 0.5 ? 1.35 : 0.78), attack: 0.015, out: this.ambience });
  }
  private cricket(): void {
    for (let k = 0; k < 3; k++) for (let i = 0; i < 4; i++) this.tone(4300 + Math.random() * 60, 0.03, { delay: k * 0.24 + i * 0.038, gain: 0.011, out: this.ambience });
  }
}
