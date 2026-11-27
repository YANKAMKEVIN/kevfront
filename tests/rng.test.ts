import { describe, expect, it } from 'vitest';
import { fbm, hashString, nextRandom, Rng, valueNoise } from '../src/core/rng';

describe('aléatoire déterministe', () => {
  it('produit la même suite pour une même graine', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    for (let i = 0; i < 50; i++) expect(a.next()).toBe(b.next());
  });
  it('reste dans [0, 1[', () => {
    let s = 1;
    for (let i = 0; i < 1000; i++) {
      const [v, n] = nextRandom(s);
      s = n;
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
  it('int et pick respectent les bornes', () => {
    const r = new Rng(3);
    for (let i = 0; i < 200; i++) {
      const v = r.int(2, 5);
      expect(v).toBeGreaterThanOrEqual(2);
      expect(v).toBeLessThanOrEqual(5);
    }
    expect(['a', 'b']).toContain(r.pick(['a', 'b']));
    expect(() => r.pick([])).toThrow();
  });
  it('hashString est stable et sensible au contenu', () => {
    expect(hashString('kevfront')).toBe(hashString('kevfront'));
    expect(hashString('kevfront')).not.toBe(hashString('kevfronT'));
  });
  it('le bruit est continu et borné', () => {
    for (let i = 0; i < 100; i++) {
      const v = valueNoise(5, i * 0.37, i * 0.11);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(Math.abs(valueNoise(1, 3.5, 2) - valueNoise(1, 3.51, 2))).toBeLessThan(0.05);
    const f = fbm(9, 4.2, 1.7);
    expect(f).toBeGreaterThanOrEqual(0);
    expect(f).toBeLessThanOrEqual(1);
  });
});
