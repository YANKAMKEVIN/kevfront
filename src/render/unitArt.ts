import type { Team, UnitType } from '../core/types';
import { ctx2d, makeCanvas, TEAM, type TeamColors } from './palette';

export type Facing = 'down' | 'up' | 'side';
/** 0 repos, 1-4 marche, 5 attaque, 6 travail. */
export type Pose = 0 | 1 | 2 | 3 | 4 | 5 | 6;

const SPRITE_SCALE = 64;
const BOX = 2.2;
const cache = new Map<string, HTMLCanvasElement>();

/** Sprite d'unité mis en cache, dessiné avec l'origine aux pieds. */
export function unitSprite(type: UnitType, team: Team, facing: Facing, pose: Pose): HTMLCanvasElement {
  const key = `${type}|${team}|${facing}|${pose}`;
  let c = cache.get(key);
  if (!c) {
    c = makeCanvas(BOX * SPRITE_SCALE, BOX * SPRITE_SCALE);
    const g = ctx2d(c);
    g.translate(c.width / 2, c.height * 0.78);
    g.scale(SPRITE_SCALE, SPRITE_SCALE);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    drawUnit(g, type, TEAM[team], team, facing, pose);
    cache.set(key, c);
  }
  return c;
}

export const SPRITE_BOX = BOX;
export const SPRITE_ANCHOR_Y = 0.78;

const SKIN = ['#F1C27D', '#C68642', '#E0AC69', '#8D5524'];
const OUTLINE = 'rgba(25,18,28,0.85)';

function drawUnit(g: CanvasRenderingContext2D, type: UnitType, tc: TeamColors, team: Team, facing: Facing, pose: Pose): void {
  // Ombre portée.
  g.fillStyle = 'rgba(10,8,20,0.32)';
  g.beginPath();
  g.ellipse(0.04, 0.02, type === 'chevalier' || type === 'baliste' ? 0.5 : 0.28, 0.12, 0, 0, Math.PI * 2);
  g.fill();
  if (type === 'baliste') return drawBallista(g, tc, team, facing, pose);
  if (type === 'chevalier') return drawKnight(g, tc, team, facing, pose);
  const walk = pose >= 1 && pose <= 4 ? Math.sin(((pose - 1) / 4) * Math.PI * 2) : 0;
  const bob = Math.abs(walk) * 0.03;
  g.save();
  g.translate(0, -bob);
  drawLegs(g, walk, facing);
  drawBody(g, tc, facing, type);
  drawHead(g, tc, team, facing, type);
  drawGear(g, tc, team, facing, type, pose);
  g.restore();
}

function drawLegs(g: CanvasRenderingContext2D, walk: number, facing: Facing): void {
  g.fillStyle = '#3B2C2A';
  const spread = facing === 'side' ? walk * 0.09 : 0;
  const lift = facing === 'side' ? 0 : walk * 0.04;
  g.fillRect(-0.1 + spread, -0.2 - Math.max(0, lift), 0.08, 0.2);
  g.fillRect(0.02 - spread, -0.2 - Math.max(0, -lift), 0.08, 0.2);
}

function drawBody(g: CanvasRenderingContext2D, tc: TeamColors, facing: Facing, type: UnitType): void {
  const wid = type === 'lancier' ? 0.22 : 0.19;
  g.fillStyle = type === 'ouvrier' ? '#8A6A48' : tc.main;
  g.strokeStyle = OUTLINE;
  g.lineWidth = 0.03;
  g.beginPath();
  g.moveTo(-wid, -0.2);
  g.quadraticCurveTo(-wid - 0.03, -0.5, -wid * 0.7, -0.56);
  g.lineTo(wid * 0.7, -0.56);
  g.quadraticCurveTo(wid + 0.03, -0.5, wid, -0.2);
  g.closePath();
  g.fill();
  g.stroke();
  // Tabard aux couleurs de l'équipe et ceinture.
  if (type === 'ouvrier') {
    g.fillStyle = tc.main;
    g.fillRect(-wid * 0.9, -0.33, wid * 1.8, 0.06);
  } else {
    g.fillStyle = tc.dark;
    g.fillRect(-wid * 0.95, -0.3, wid * 1.9, 0.05);
    if (facing !== 'up') {
      g.fillStyle = tc.light;
      g.fillRect(-0.035, -0.53, 0.07, 0.22);
    }
  }
  if (type === 'lancier') {
    g.fillStyle = tc.metal;
    g.beginPath();
    g.ellipse(0, -0.52, wid * 0.95, 0.07, 0, 0, Math.PI * 2);
    g.fill();
  }
}

function drawHead(g: CanvasRenderingContext2D, tc: TeamColors, team: Team, facing: Facing, type: UnitType): void {
  const hy = -0.7;
  g.fillStyle = SKIN[(team * 2 + type.length) % SKIN.length] ?? SKIN[0] ?? '#F1C27D';
  g.strokeStyle = OUTLINE;
  g.lineWidth = 0.03;
  g.beginPath();
  g.arc(0, hy, 0.15, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  if (facing !== 'up') {
    g.fillStyle = '#231A1E';
    const ex = facing === 'side' ? 0.06 : 0.055;
    g.fillRect(ex - 0.015, hy - 0.02, 0.03, 0.035);
    if (facing === 'down') g.fillRect(-ex - 0.015, hy - 0.02, 0.03, 0.035);
  }
  switch (type) {
    case 'ouvrier':
      g.fillStyle = '#C9A15A';
      g.beginPath();
      g.ellipse(0, hy - 0.08, 0.22, 0.07, 0, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(0, hy - 0.1, 0.12, Math.PI, 0);
      g.fill();
      break;
    case 'lancier':
      g.fillStyle = tc.metal;
      g.beginPath();
      g.arc(0, hy - 0.02, 0.165, Math.PI * 1.02, Math.PI * 1.98);
      g.lineTo(0.17, hy + 0.02);
      g.lineTo(-0.17, hy + 0.02);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = tc.cloth;
      g.fillRect(-0.02, hy - 0.26, 0.04, 0.1);
      break;
    case 'archer':
      g.fillStyle = tc.dark;
      g.beginPath();
      g.arc(0, hy - 0.01, 0.17, Math.PI * 0.95, Math.PI * 2.05);
      g.lineTo(facing === 'side' ? -0.2 : 0.12, hy + 0.12);
      g.lineTo(-0.15, hy + 0.08);
      g.closePath();
      g.fill();
      if (facing === 'up') {
        g.beginPath();
        g.arc(0, hy, 0.16, 0, Math.PI * 2);
        g.fill();
      }
      break;
    default:
      break;
  }
}

function drawGear(g: CanvasRenderingContext2D, tc: TeamColors, team: Team, facing: Facing, type: UnitType, pose: Pose): void {
  const attacking = pose === 5;
  const working = pose === 6;
  g.strokeStyle = OUTLINE;
  g.lineWidth = 0.03;
  if (type === 'ouvrier') {
    const ang = working ? -1.9 : attacking ? -0.6 : -0.3;
    g.save();
    g.translate(facing === 'side' ? 0.12 : 0.17, -0.38);
    g.rotate(ang);
    g.fillStyle = '#7A5230';
    g.fillRect(-0.02, -0.02, 0.36, 0.045);
    g.fillStyle = '#9AA3AD';
    g.beginPath();
    g.moveTo(0.33, -0.12);
    g.quadraticCurveTo(0.4, 0, 0.33, 0.12);
    g.lineTo(0.3, 0);
    g.closePath();
    g.fill();
    g.restore();
    return;
  }
  if (type === 'lancier') {
    const thrust = attacking ? 0.16 : 0;
    g.save();
    if (facing === 'side') {
      g.translate(0.05 + thrust, -0.4);
      g.rotate(-0.12);
      g.fillStyle = '#7A5230';
      g.fillRect(-0.3, -0.02, 0.85, 0.04);
      g.fillStyle = '#D9DEE3';
      g.beginPath();
      g.moveTo(0.55, -0.06);
      g.lineTo(0.72, 0);
      g.lineTo(0.55, 0.06);
      g.closePath();
      g.fill();
    } else {
      g.translate(0.2, -0.3 - thrust);
      g.fillStyle = '#7A5230';
      g.fillRect(-0.02, -0.72, 0.04, 0.9);
      g.fillStyle = '#D9DEE3';
      g.beginPath();
      g.moveTo(-0.06, -0.72);
      g.lineTo(0, -0.88);
      g.lineTo(0.06, -0.72);
      g.closePath();
      g.fill();
    }
    g.restore();
    if (facing !== 'up') drawShield(g, tc, team, facing === 'side' ? -0.05 : -0.18, -0.36, 0.15);
    return;
  }
  // Archère : arc et carquois.
  g.fillStyle = '#6B4A2F';
  g.fillRect(facing === 'up' ? -0.05 : -0.2, -0.62, 0.08, 0.3);
  g.strokeStyle = '#8B5A2B';
  g.lineWidth = 0.045;
  const draw = attacking ? 0.12 : 0;
  g.beginPath();
  if (facing === 'side') {
    g.arc(0.12, -0.42, 0.26, -1.2, 1.2);
    g.stroke();
    g.strokeStyle = '#EDE6D6';
    g.lineWidth = 0.015;
    g.beginPath();
    g.moveTo(0.12 + Math.cos(-1.2) * 0.26, -0.42 + Math.sin(-1.2) * 0.26);
    g.lineTo(0.12 - draw, -0.42);
    g.lineTo(0.12 + Math.cos(1.2) * 0.26, -0.42 + Math.sin(1.2) * 0.26);
    g.stroke();
  } else {
    g.arc(0.2, -0.42 + (facing === 'up' ? 0.05 : 0), 0.24, Math.PI * 1.2, Math.PI * 1.8);
    g.stroke();
  }
}

export function drawShield(g: CanvasRenderingContext2D, tc: TeamColors, team: Team, x: number, y: number, r: number): void {
  g.fillStyle = tc.dark;
  g.strokeStyle = OUTLINE;
  g.lineWidth = 0.03;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = tc.main;
  g.beginPath();
  g.arc(x, y, r * 0.75, 0, Math.PI * 2);
  g.fill();
  drawEmblem(g, team, x, y, r * 0.5, tc.light);
}

/** Emblème : soleil d'ambre pour la Ligue, flocon pour le Givre. */
export function drawEmblem(g: CanvasRenderingContext2D, team: Team, x: number, y: number, r: number, color: string): void {
  g.fillStyle = color;
  g.strokeStyle = color;
  if (team === 0) {
    g.beginPath();
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const rr = k % 2 ? r * 0.55 : r;
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();
  } else {
    g.lineWidth = r * 0.28;
    g.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI;
      g.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r);
      g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    g.stroke();
  }
}

function drawKnight(g: CanvasRenderingContext2D, tc: TeamColors, team: Team, facing: Facing, pose: Pose): void {
  const walk = pose >= 1 && pose <= 4 ? Math.sin(((pose - 1) / 4) * Math.PI * 2) : 0;
  const coat = team === 0 ? '#8A5A36' : '#E8ECEF';
  const mane = team === 0 ? '#3A2618' : '#8FA3B5';
  g.strokeStyle = OUTLINE;
  g.lineWidth = 0.03;
  g.fillStyle = coat;
  if (facing === 'side') {
    for (const lx of [-0.3, -0.18, 0.18, 0.3]) g.fillRect(lx + walk * (lx > 0 ? 0.05 : -0.05), -0.3, 0.07, 0.3);
    g.beginPath();
    g.ellipse(0, -0.42, 0.42, 0.17, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(0.3, -0.5);
    g.lineTo(0.48, -0.78);
    g.lineTo(0.6, -0.72);
    g.lineTo(0.45, -0.45);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = mane;
    g.fillRect(0.34, -0.74, 0.06, 0.22);
    g.fillRect(-0.48, -0.5, 0.08, 0.18);
    // Caparaçon.
    g.fillStyle = tc.cloth;
    g.fillRect(-0.24, -0.56, 0.36, 0.2);
    g.fillStyle = tc.main;
    g.fillRect(-0.24, -0.4, 0.36, 0.05);
  } else {
    g.fillRect(-0.13, -0.28 + walk * 0.03, 0.07, 0.28);
    g.fillRect(0.06, -0.28 - walk * 0.03, 0.07, 0.28);
    g.beginPath();
    g.ellipse(0, -0.42, 0.18, 0.3, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = tc.cloth;
    g.fillRect(-0.19, -0.5, 0.38, 0.2);
    if (facing === 'down') {
      g.fillStyle = coat;
      g.beginPath();
      g.ellipse(0, -0.14, 0.1, 0.16, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
  }
  // Cavalier.
  g.save();
  g.translate(facing === 'side' ? -0.04 : 0, -0.38);
  g.scale(0.9, 0.9);
  drawBody(g, tc, facing, 'chevalier');
  const hy = -0.7;
  g.fillStyle = tc.metal;
  g.beginPath();
  g.arc(0, hy, 0.16, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = '#231A1E';
  if (facing !== 'up') g.fillRect(-0.1, hy - 0.02, 0.2, 0.035);
  g.fillStyle = tc.cloth;
  g.beginPath();
  g.moveTo(0, hy - 0.15);
  g.quadraticCurveTo(-0.2, hy - 0.35, -0.28, hy - 0.12);
  g.quadraticCurveTo(-0.12, hy - 0.2, 0, hy - 0.12);
  g.fill();
  // Lance.
  const thrust = pose === 5 ? 0.2 : 0;
  g.fillStyle = '#7A5230';
  if (facing === 'side') g.fillRect(-0.2 + thrust, -0.42, 0.95, 0.045);
  else g.fillRect(0.2, -1.05 - thrust, 0.045, 0.8);
  g.restore();
  if (facing !== 'up') drawShield(g, tc, team, facing === 'side' ? -0.12 : -0.2, -0.62, 0.12);
}

function drawBallista(g: CanvasRenderingContext2D, tc: TeamColors, team: Team, facing: Facing, pose: Pose): void {
  const wood = '#7A5230';
  const woodD = '#5A3B22';
  g.strokeStyle = OUTLINE;
  g.lineWidth = 0.03;
  const side = facing === 'side';
  const len = side ? 0.8 : 0.5;
  const wid = side ? 0.32 : 0.55;
  // Roues.
  g.fillStyle = woodD;
  for (const wx of side ? [-0.28, 0.28] : [-0.3, 0.3]) {
    g.beginPath();
    g.arc(wx, -0.12, 0.13, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  g.fillStyle = wood;
  g.beginPath();
  g.rect(-len / 2, -0.38, len, wid * 0.5);
  g.fill();
  g.stroke();
  g.fillStyle = tc.cloth;
  g.fillRect(-len / 2, -0.24, len, 0.06);
  // Arc métallique et carreau.
  const drawn = pose === 5 ? 0 : 0.08;
  g.strokeStyle = tc.metal;
  g.lineWidth = 0.06;
  g.beginPath();
  if (side) {
    g.moveTo(0.2, -0.85);
    g.quadraticCurveTo(0.38, -0.5, 0.2, -0.3);
  } else {
    g.moveTo(-0.42, -0.55);
    g.quadraticCurveTo(0, facing === 'down' ? -0.35 : -0.75, 0.42, -0.55);
  }
  g.stroke();
  g.strokeStyle = '#EDE6D6';
  g.lineWidth = 0.02;
  g.beginPath();
  if (side) {
    g.moveTo(0.2, -0.85);
    g.lineTo(0.05 - drawn, -0.56);
    g.lineTo(0.2, -0.3);
  } else {
    g.moveTo(-0.42, -0.55);
    g.lineTo(0, -0.55 + (facing === 'down' ? -drawn : drawn));
    g.lineTo(0.42, -0.55);
  }
  g.stroke();
  if (pose !== 5) {
    g.fillStyle = '#D9DEE3';
    if (side) g.fillRect(-0.05, -0.58, 0.45, 0.04);
    else g.fillRect(-0.02, facing === 'down' ? -0.6 : -0.75, 0.04, 0.3);
  }
  drawEmblem(g, team, side ? -0.22 : 0, -0.31, 0.06, tc.light);
}
