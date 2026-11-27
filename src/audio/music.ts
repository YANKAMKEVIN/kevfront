import { audio } from './sfx';

/** Musique générative médiévale : nappe d'accords et mélodie de luth pentatonique. */
const CHORDS: number[][] = [
  [146.83, 220.0, 293.66],
  [130.81, 196.0, 261.63],
  [116.54, 174.61, 233.08],
  [130.81, 196.0, 261.63],
];
const SCALE = [293.66, 329.63, 349.23, 392.0, 440.0, 523.25, 587.33];

export class Music {
  private timer: number | null = null;
  private step = 0;
  private mood: 'calme' | 'bataille' = 'calme';

  start(mood: 'calme' | 'bataille' = 'calme'): void {
    this.mood = mood;
    if (this.timer !== null) return;
    this.timer = window.setInterval(() => this.tick(), 600);
  }

  setMood(mood: 'calme' | 'bataille'): void {
    this.mood = mood;
  }

  stop(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }

  private tick(): void {
    const c = audio.ctx;
    const out = audio.musicGain;
    if (!c || !out || audio.musicVolume <= 0 || c.state !== 'running') return;
    const t = c.currentTime + 0.05;
    const bar = Math.floor(this.step / 8) % CHORDS.length;
    const chord = CHORDS[bar] ?? CHORDS[0] ?? [];
    if (this.step % 8 === 0) {
      for (const f of chord) this.pad(c, out, f, t, 4.6);
    }
    const busy = this.mood === 'bataille';
    if (busy && this.step % 2 === 0) this.drum(c, out, t);
    const play = busy ? Math.random() < 0.75 : Math.random() < 0.45;
    if (play) {
      const n = SCALE[Math.floor(Math.random() * SCALE.length)] ?? 440;
      this.pluck(c, out, n * (Math.random() < 0.2 ? 0.5 : 1), t);
    }
    this.step++;
  }

  private pad(c: AudioContext, out: GainNode, f: number, t: number, dur: number): void {
    const o = c.createOscillator();
    const o2 = c.createOscillator();
    const g = c.createGain();
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    o.type = 'sawtooth';
    o2.type = 'triangle';
    o.frequency.value = f;
    o2.frequency.value = f * 1.003;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 1.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp);
    o2.connect(lp);
    lp.connect(g).connect(out);
    o.start(t);
    o2.start(t);
    o.stop(t + dur + 0.1);
    o2.stop(t + dur + 0.1);
  }

  private pluck(c: AudioContext, out: GainNode, f: number, t: number): void {
    const o = c.createOscillator();
    const g = c.createGain();
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3000, t);
    lp.frequency.exponentialRampToValueAtTime(400, t + 0.6);
    o.type = 'triangle';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    o.connect(lp).connect(g).connect(out);
    o.start(t);
    o.stop(t + 1.2);
  }

  private drum(c: AudioContext, out: GainNode, t: number): void {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.25);
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.35);
  }
}

export const music = new Music();
