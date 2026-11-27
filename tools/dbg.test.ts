import { test } from 'vitest';
import { newGame, updateGame, elapsed } from '../src/core/game';
import { distToEntity } from '../src/core/world';
test('dbg', () => {
  const g = newGame({ kind: 'mission', missionId: process.env.ONLY ?? 'm1' }, true);
  const w = g.world;
  let wid = 0;
  while (elapsed(g) < 150) {
    updateGame(g);
    if (!wid) { const u = w.units.find((u) => u.order.kind === 'gather' && u.order.res === 'bois'); if (u) wid = u.id; }
    if (w.tick % 40 === 0 && elapsed(g) > 50) {
      const u = w.units.find((u) => u.id === wid);
      const f = w.buildings.find((b) => b.team === 0 && b.built < 1);
      const bu = f && w.units.find((u) => u.order.kind === 'build' && u.order.target === f.id);
      console.log(Math.round(elapsed(g)), u && JSON.stringify({x:+u.x.toFixed(2),y:+u.y.toFixed(2),o:u.order,c:u.carry,p:u.path.length,i:u.pathIdx,s:u.stuck.toFixed(1)}), f && JSON.stringify({tx:f.tx,ty:f.ty,built:f.built}), bu && JSON.stringify({x:bu.x.toFixed(2),y:bu.y.toFixed(2),d:distToEntity(bu.x,bu.y,f!).toFixed(2),p:bu.path, i:bu.pathIdx}));
    }
  }
});
