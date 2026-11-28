/** Effets sonores synthétisés (Web Audio), sans fichier externe. */
export type Sfx =
  | 'clic' | 'selection' | 'ordre' | 'attaque' | 'tir' | 'impact' | 'mort' | 'effondrement'
  | 'construit' | 'forme' | 'alerte' | 'recolte' | 'erreur' | 'victoire' | 'defaite' | 'recherche';

class AudioEngine {
  ctx: AudioContext | null = null;
  sfxGain: GainNode | null = null;
  musicGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private last = new Map<Sfx, number>();
  private wasRunning = false;
  sfxVolume = 0.8;
  musicVolume = 0.5;

  /** Doit être appelé suite à un geste de l'utilisateur. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.sfxGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.sfxGain.connect(this.ctx.destination);
    this.musicGain.connect(this.ctx.destination);
    this.setVolumes(this.sfxVolume, this.musicVolume);
    const len = this.ctx.sampleRate;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  /** Coupe le son pendant que la page est cachée (économise la batterie sur mobile). */
  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') {
      this.wasRunning = true;
      void this.ctx.suspend();
    }
  }

  /** Relance le son au retour, seulement s'il jouait avant la mise en veille. */
  resume(): void {
    if (this.ctx && this.wasRunning && this.ctx.state === 'suspended') void this.ctx.resume();
    this.wasRunning = false;
  }

  setVolumes(sfx: number, music: number): void {
    this.sfxVolume = sfx;
    this.musicVolume = music;
    if (this.sfxGain) this.sfxGain.gain.value = sfx * 0.55;
    if (this.musicGain) this.musicGain.gain.value = music * 0.35;
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, when = 0, slide = 0): void {
    const c = this.ctx;
    if (!c || !this.sfxGain) return;
    const t = c.currentTime + when;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfxGain);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private noise(dur: number, freq: number, vol: number, when = 0, q = 1): void {
    const c = this.ctx;
    if (!c || !this.sfxGain || !this.noiseBuf) return;
    const t = c.currentTime + when;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.sfxGain);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }

  play(s: Sfx): void {
    if (!this.ctx || this.sfxVolume <= 0) return;
    const now = this.ctx.currentTime;
    const minGap = s === 'tir' || s === 'impact' ? 0.06 : s === 'recolte' ? 0.15 : 0.05;
    if (now - (this.last.get(s) ?? -1) < minGap) return;
    this.last.set(s, now);
    switch (s) {
      case 'clic': this.tone(660, 0.06, 'triangle', 0.2); break;
      case 'selection': this.tone(520, 0.08, 'triangle', 0.2); this.tone(780, 0.08, 'triangle', 0.15, 0.05); break;
      case 'ordre': this.tone(440, 0.07, 'square', 0.08); this.tone(587, 0.09, 'triangle', 0.15, 0.05); break;
      case 'attaque': this.tone(330, 0.08, 'sawtooth', 0.1); this.tone(247, 0.12, 'sawtooth', 0.1, 0.06); break;
      case 'tir': this.noise(0.12, 2500, 0.18, 0, 2); break;
      case 'impact': this.noise(0.08, 900, 0.25, 0, 1.5); this.tone(1800 + Math.random() * 600, 0.07, 'square', 0.04); break;
      case 'mort': this.noise(0.25, 400, 0.25); this.tone(220, 0.3, 'sawtooth', 0.06, 0, 0.5); break;
      case 'effondrement': this.noise(0.9, 180, 0.5, 0, 0.7); this.noise(0.6, 600, 0.25, 0.1); break;
      case 'construit': [523, 659, 784].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.16, i * 0.08)); break;
      case 'forme': this.tone(392, 0.12, 'triangle', 0.16); this.tone(523, 0.18, 'triangle', 0.16, 0.08); break;
      case 'recherche': [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.22, 'sine', 0.14, i * 0.07)); break;
      case 'alerte': this.tone(220, 0.35, 'sawtooth', 0.12, 0, 1.4); this.tone(220, 0.35, 'sawtooth', 0.12, 0.4, 1.4); break;
      case 'recolte': this.tone(1200, 0.05, 'sine', 0.06); break;
      case 'erreur': this.tone(180, 0.15, 'square', 0.1); break;
      case 'victoire': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.18, i * 0.14)); break;
      case 'defaite': [392, 330, 294, 196].forEach((f, i) => this.tone(f, 0.5, 'sawtooth', 0.08, i * 0.25)); break;
    }
  }
}

export const audio = new AudioEngine();
