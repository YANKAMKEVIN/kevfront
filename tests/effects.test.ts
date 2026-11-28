import { describe, expect, it } from 'vitest';
import { Effects } from '../src/render/effects';
import { Camera } from '../src/render/camera';

describe('rendu : particules et caméra sans allocation', () => {
  it('les particules mortes sont recyclées', () => {
    const fx = new Effects();
    for (let i = 0; i < 100; i++) fx.burst('spark', 5, 5, 3, '#fff', 1, 0.05, 0.3);
    expect(fx.list.length).toBe(300);
    fx.update(1);
    expect(fx.list.length).toBe(0);
    expect(fx.pooled()).toBe(300);
    // Une nouvelle salve réutilise la réserve.
    fx.burst('dust', 1, 1, 50, '#000');
    expect(fx.pooled()).toBe(250);
    const p = fx.list[0];
    expect(p?.kind).toBe('dust');
    expect(p?.life).toBe(p?.max);
    expect(p?.text).toBeUndefined();
  });

  it('le nombre de particules reste plafonné', () => {
    const fx = new Effects();
    for (let i = 0; i < 400; i++) fx.burst('ember', 0, 0, 5, '#f80', 1, 0.05, 5);
    expect(fx.list.length).toBe(600);
  });

  it('les survivantes gardent leur ordre et leur état', () => {
    const fx = new Effects();
    fx.add({ kind: 'text', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, max: 0.2, size: 0, color: '#fff', text: 'a' });
    fx.add({ kind: 'text', x: 1, y: 0, z: 0, vx: 0, vy: 0, vz: 0, max: 2, size: 0, color: '#fff', text: 'b' });
    fx.add({ kind: 'text', x: 2, y: 0, z: 0, vx: 0, vy: 0, vz: 0, max: 2, size: 0, color: '#fff', text: 'c' });
    fx.update(0.5);
    expect(fx.list.map((p) => p.text)).toEqual(['b', 'c']);
  });

  it('toScreenInto équivaut à toScreen sans créer d’objet', () => {
    const cam = new Camera(64, 64);
    cam.viewW = 390;
    cam.viewH = 844;
    cam.zoom = 1.3;
    cam.centerOn(20, 30);
    const out = { x: 0, y: 0 };
    const r = cam.toScreenInto(12.5, 33.25, out);
    expect(r).toBe(out);
    expect(out).toEqual(cam.toScreen(12.5, 33.25));
    const back = cam.toWorld(out.x, out.y);
    expect(back.x).toBeCloseTo(12.5);
    expect(back.y).toBeCloseTo(33.25);
  });
});
