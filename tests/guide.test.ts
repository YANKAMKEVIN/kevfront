import { describe, expect, it } from 'vitest';
import { commandSmart } from '../src/core/commands';
import { newGame } from '../src/core/game';
import { emptyStep, guideFinished, guideStep, guideText } from '../src/core/guide';

const m1 = () => newGame({ kind: 'mission', missionId: 'm1' });

describe('premier geste guidé', () => {
  it('sans sélection, la main désigne un ouvrier du joueur, au-dessus de ses pieds', () => {
    const g = m1();
    const out = emptyStep();
    expect(guideStep(g.world, new Set(), out)).toBe('ouvrier');
    const u = g.world.units.find((x) => x.id === out.id);
    expect(u).toMatchObject({ team: 0, type: 'ouvrier' });
    expect(out.x).toBe(u?.x);
    expect(out.y).toBeCloseTo((u?.y ?? 0) - 0.4);
  });

  it('un ouvrier choisi : la main passe sur le gisement d’ambre exploré le plus proche', () => {
    const g = m1();
    const w = g.world;
    const u = w.units.find((x) => x.team === 0 && x.type === 'ouvrier')!;
    const out = emptyStep();
    expect(guideStep(w, new Set([u.id]), out)).toBe('ambre');
    const mine = w.mines.find((m) => m.id === out.id)!;
    expect(w.explored[mine.ty * w.map.w + mine.tx]).toBe(1);
    expect([out.x, out.y]).toEqual([mine.tx + 1, mine.ty + 1]);
    const d = (m: { tx: number; ty: number }) => (m.tx + 1 - u.x) ** 2 + (m.ty + 1 - u.y) ** 2;
    for (const m of w.mines) if (w.explored[m.ty * w.map.w + m.tx] === 1 && m.amount > 0) expect(d(mine)).toBeLessThanOrEqual(d(m));
  });

  it('un bâtiment ou un ennemi sélectionné ne compte pas : retour à l’ouvrier', () => {
    const g = m1();
    const hall = g.world.buildings.find((b) => b.team === 0)!;
    expect(guideStep(g.world, new Set([hall.id]), emptyStep())).toBe('ouvrier');
  });

  it('aucun gisement visible : pas de main plutôt qu’une main qui montre le vide', () => {
    const g = m1();
    const u = g.world.units.find((x) => x.team === 0 && x.type === 'ouvrier')!;
    for (const m of g.world.mines) m.amount = 0;
    expect(guideStep(g.world, new Set([u.id]), emptyStep())).toBe('aucun');
    expect(guideFinished(g.world)).toBe(false);
  });

  it('dès qu’un ouvrier récolte, le guidage est fini et ne revient pas', () => {
    const g = m1();
    const w = g.world;
    const u = w.units.find((x) => x.team === 0 && x.type === 'ouvrier')!;
    const out = emptyStep();
    guideStep(w, new Set([u.id]), out);
    expect(commandSmart(w, 0, [u.id], out.x, out.y)).toBe('gather');
    expect(guideFinished(w)).toBe(true);
    expect(guideStep(w, new Set(), out)).toBe('aucun');
    expect(out.id).toBe(0);
  });

  it('partie terminée ou plus d’ouvrier : rien à montrer', () => {
    const g = m1();
    g.world.outcome = 'victoire';
    expect(guideStep(g.world, new Set(), emptyStep())).toBe('aucun');
    const h = m1();
    h.world.units = h.world.units.filter((u) => u.type !== 'ouvrier');
    expect(guideStep(h.world, new Set(), emptyStep())).toBe('aucun');
  });

  it('consignes courtes, au doigt et à la souris', () => {
    expect(guideText('ouvrier', true)).toBe('Touchez un ouvrier');
    expect(guideText('ambre', true)).toMatch(/^Touchez l’ambre/);
    expect(guideText('ambre', false)).toMatch(/^Clic droit/);
    expect(guideText('ouvrier', false)).toMatch(/^Cliquez/);
    expect(guideText('aucun', true)).toBe('');
  });
});
