import type { SimEvent } from '../core/types';
import { AMBER, TEAM } from './palette';
import type { Camera } from './camera';

type Kind = 'spark' | 'smoke' | 'debris' | 'dust' | 'ember' | 'text' | 'ring' | 'glow';

interface Particle {
  kind: Kind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  size: number;
  color: string;
  text?: string;
}

const MAX_PARTICLES = 600;
const PT = { x: 0, y: 0 };

/** Particules monde (étincelles, fumée, débris, textes flottants). */
export class Effects {
  list: Particle[] = [];
  shake = 0;
  private seed = 1;

  private rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /** Particules mortes gardées pour être réutilisées (pas d'allocation en régime établi). */
  private pool: Particle[] = [];

  add(p: Omit<Particle, 'life'> & { life?: number }): void {
    let q: Particle | undefined;
    if (this.list.length >= MAX_PARTICLES) q = this.list.shift();
    else q = this.pool.pop();
    if (!q) q = { kind: p.kind, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 0, size: 0, color: '' };
    q.kind = p.kind;
    q.x = p.x;
    q.y = p.y;
    q.z = p.z;
    q.vx = p.vx;
    q.vy = p.vy;
    q.vz = p.vz;
    q.max = p.max;
    q.life = p.life ?? p.max;
    q.size = p.size;
    q.color = p.color;
    q.text = p.text;
    this.list.push(q);
  }

  /** Taille de la réserve (tests). */
  pooled(): number {
    return this.pool.length;
  }

  burst(kind: Kind, x: number, y: number, n: number, color: string, speed = 1.5, size = 0.06, max = 0.6): void {
    for (let i = 0; i < n; i++) {
      const a = this.rnd() * Math.PI * 2;
      const s = speed * (0.3 + this.rnd() * 0.7);
      this.add({ kind, x, y, z: 0.3 + this.rnd() * 0.3, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: 1 + this.rnd() * 2, max: max * (0.6 + this.rnd() * 0.6), size, color });
    }
  }

  text(x: number, y: number, text: string, color: string): void {
    this.add({ kind: 'text', x, y, z: 0.9, vx: 0, vy: 0, vz: 0.8, max: 1.3, size: 0, color, text });
  }

  /** Traduit les événements de simulation en effets visuels. */
  onEvents(events: SimEvent[], visible: (x: number, y: number) => boolean): void {
    for (const e of events) {
      switch (e.t) {
        case 'hit':
          if (visible(e.x, e.y)) this.burst('spark', e.x, e.y, e.building ? 4 : 3, e.building ? '#D8C8A8' : '#FFE7A8', 1.2, 0.05, 0.35);
          break;
        case 'death':
          if (!visible(e.x, e.y)) break;
          this.burst('dust', e.x, e.y, 8, 'rgba(210,200,185,0.7)', 0.8, 0.14, 0.9);
          this.burst('spark', e.x, e.y, 5, TEAM[e.team].light, 1.4, 0.05, 0.5);
          break;
        case 'destroyed':
          if (!visible(e.x, e.y)) break;
          this.shake = Math.min(1, this.shake + 0.5 + e.size * 0.1);
          this.burst('debris', e.x, e.y, 18 + e.size * 6, '#8A6142', 2.6, 0.09, 1.2);
          this.burst('smoke', e.x, e.y, 14 + e.size * 4, 'rgba(70,62,60,0.55)', 0.9, 0.35, 2.4);
          this.burst('ember', e.x, e.y, 16, '#FF9A3C', 1.8, 0.05, 1.4);
          this.add({ kind: 'ring', x: e.x, y: e.y, z: 0, vx: 0, vy: 0, vz: 0, max: 0.7, size: e.size, color: 'rgba(255,220,160,0.7)' });
          break;
        case 'gathered':
          if (e.team === 0) this.text(e.x, e.y - 0.6, `+${e.amount}`, e.res === 'ambre' ? AMBER.glow : '#C9A06A');
          break;
        case 'trained':
          if (visible(e.x, e.y)) this.add({ kind: 'ring', x: e.x, y: e.y, z: 0, vx: 0, vy: 0, vz: 0, max: 0.6, size: 0.6, color: TEAM[e.team].light });
          break;
        case 'built':
          if (visible(e.x, e.y)) {
            this.burst('dust', e.x, e.y, 14, 'rgba(225,210,180,0.7)', 1.4, 0.18, 1.1);
            this.burst('glow', e.x, e.y, 10, AMBER.glow, 1.0, 0.06, 1.0);
          }
          break;
        default:
          break;
      }
    }
  }

  update(dt: number): void {
    this.shake = Math.max(0, this.shake - dt * 2.2);
    for (const p of this.list) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.kind === 'spark' || p.kind === 'debris' || p.kind === 'ember') {
        p.vz -= 6 * dt;
        if (p.z < 0) {
          p.z = 0;
          p.vz *= -0.3;
          p.vx *= 0.6;
          p.vy *= 0.6;
        }
      } else if (p.kind === 'smoke' || p.kind === 'dust') {
        p.vx *= 1 - dt * 1.5;
        p.vy *= 1 - dt * 1.5;
        p.vz = p.kind === 'smoke' ? 0.6 : 0.2;
      }
    }
    // Compactage en place : les particules mortes retournent dans la réserve.
    let n = 0;
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i] as Particle;
      if (p.life > 0) this.list[n++] = p;
      else this.pool.push(p);
    }
    this.list.length = n;
  }

  draw(g: CanvasRenderingContext2D, cam: Camera): void {
    const sc = cam.scale;
    for (const p of this.list) {
      const t = p.life / p.max;
      const s = cam.toScreenInto(p.x, p.y, PT);
      const sy = s.y - p.z * sc;
      g.globalAlpha = Math.max(0, Math.min(1, t * 1.5));
      switch (p.kind) {
        case 'text':
          g.font = `800 ${Math.round(13 * Math.max(0.8, cam.zoom))}px Nunito, system-ui, sans-serif`;
          g.textAlign = 'center';
          g.lineWidth = 3;
          g.strokeStyle = 'rgba(20,14,10,0.8)';
          g.strokeText(p.text ?? '', s.x, sy);
          g.fillStyle = p.color;
          g.fillText(p.text ?? '', s.x, sy);
          break;
        case 'ring': {
          const r = (1 - t) * p.size * sc * 1.2 + 4;
          g.strokeStyle = p.color;
          g.lineWidth = 3 * t + 1;
          g.beginPath();
          g.ellipse(s.x, s.y, r, r * 0.5, 0, 0, Math.PI * 2);
          g.stroke();
          break;
        }
        case 'smoke':
        case 'dust': {
          const r = p.size * sc * (1.6 - t * 0.8);
          g.fillStyle = p.color;
          g.beginPath();
          g.arc(s.x, sy, r, 0, Math.PI * 2);
          g.fill();
          break;
        }
        case 'glow':
        case 'ember':
          g.fillStyle = p.color;
          g.globalCompositeOperation = 'lighter';
          g.beginPath();
          g.arc(s.x, sy, Math.max(1, p.size * sc), 0, Math.PI * 2);
          g.fill();
          g.globalCompositeOperation = 'source-over';
          break;
        default:
          g.fillStyle = p.color;
          g.fillRect(s.x - (p.size * sc) / 2, sy - (p.size * sc) / 2, Math.max(1.5, p.size * sc), Math.max(1.5, p.size * sc));
      }
    }
    g.globalAlpha = 1;
  }
}

interface Flake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  ph: number;
}

/** Ambiance à l'écran : pollen, feuilles mortes ou neige selon le biome. */
export class Ambient {
  private flakes: Flake[] = [];
  constructor(private kind: 'pollen' | 'feuilles' | 'neige', count: number) {
    for (let i = 0; i < count; i++) this.flakes.push(this.spawn(Math.random() * 1000, Math.random() * 800));
  }

  private spawn(x: number, y: number): Flake {
    const k = this.kind;
    return {
      x, y,
      vx: k === 'feuilles' ? 20 + Math.random() * 25 : (Math.random() - 0.5) * 12,
      vy: k === 'neige' ? 22 + Math.random() * 30 : k === 'feuilles' ? 18 + Math.random() * 20 : -4 - Math.random() * 6,
      r: k === 'neige' ? 1 + Math.random() * 2.2 : k === 'feuilles' ? 3 + Math.random() * 2 : 1 + Math.random() * 1.5,
      ph: Math.random() * 6.28,
    };
  }

  draw(g: CanvasRenderingContext2D, w: number, h: number, dt: number, time: number): void {
    for (const f of this.flakes) {
      f.x += (f.vx + Math.sin(time * 1.3 + f.ph) * 10) * dt;
      f.y += f.vy * dt;
      if (f.y > h + 10 || f.y < -10 || f.x > w + 10 || f.x < -10) {
        const n = this.spawn(Math.random() * w, this.kind === 'pollen' ? h + 5 : -5);
        if (this.kind === 'feuilles' && Math.random() < 0.5) {
          n.x = -5;
          n.y = Math.random() * h;
        }
        Object.assign(f, n);
      }
      if (this.kind === 'neige') {
        g.fillStyle = 'rgba(255,255,255,0.8)';
        g.beginPath();
        g.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        g.fill();
      } else if (this.kind === 'feuilles') {
        g.save();
        g.translate(f.x, f.y);
        g.rotate(time * 2 + f.ph);
        g.fillStyle = f.ph > 3 ? 'rgba(214,120,50,0.85)' : 'rgba(232,170,60,0.85)';
        g.beginPath();
        g.ellipse(0, 0, f.r, f.r * 0.5, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      } else {
        g.fillStyle = `rgba(255,245,190,${0.35 + 0.35 * Math.sin(time * 3 + f.ph)})`;
        g.beginPath();
        g.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
}
