// Ember Banner — canvas rendering. Every tile, unit silhouette, banner and
// panel is drawn with paths and gradients; the game ships no image files.
// Layout is a fixed 1280x800 stage: board left, command panel right.

import { CLASSES, COLS, MISSIONS, ROWS, TERRAIN } from './config.js';
import { key, living, missionScore, terrainAt } from './engine.js';

export const W = 1280, H = 800;
export const OX = 24, OY = 104, TILE = 64;
export const PX = 816, PW = 440;
export const tileCenter = (x, y) => ({ cx: OX + x * TILE + TILE / 2, cy: OY + y * TILE + TILE / 2 });

const INK = '#f3e7cf', DIM = '#c9b48c', PANEL = '#241a12', EDGE = '#57402a';
const GOLD = '#e8b34b', PLAYER = '#3f8f7a', ENEMY = '#c0453e';

function hash2(x, y) { let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635; h = Math.imul(h ^ (h >> 13), 1274126177); return ((h ^ (h >> 16)) >>> 0) / 4294967296; }
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(ctx, s, x, y, size, color = INK, align = 'left', weight = '600') {
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.fillText(s, x, y);
}
function wrap(ctx, s, x, y, width, size, color = DIM, lineH = size + 5) {
  ctx.font = `500 ${size}px Georgia, serif`;
  const words = s.split(' '); let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > width && line) {
      text(ctx, line.trim(), x, yy, size, color, 'left', '500'); line = ''; yy += lineH;
    }
    line += word + ' ';
  }
  if (line.trim()) text(ctx, line.trim(), x, yy, size, color, 'left', '500');
  return yy + lineH;
}
function button(ctx, state, id, x, y, w, h, label, opts = {}) {
  const hover = state.mouse.x >= x && state.mouse.x <= x + w && state.mouse.y >= y && state.mouse.y <= y + h;
  ctx.fillStyle = opts.disabled ? '#33261a' : hover ? '#6b4a26' : opts.primary ? '#7a3b2e' : '#453019';
  rr(ctx, x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = opts.primary ? GOLD : EDGE; ctx.lineWidth = opts.primary ? 2 : 1;
  rr(ctx, x, y, w, h, 8); ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 17,
       opts.disabled ? '#8a755a' : INK, 'center', '700');
  if (!opts.disabled) state.buttons.push({ id, x, y, w, h });
}

// ---------- terrain ----------
const GROUND = { '.': ['#8a9a58', '#7d8c4f'], 'R': ['#a08b62', '#94805a'], '=': ['#9a7a4e', '#8a6c44'],
  'T': ['#5d7a44', '#54703e'], '^': ['#9a8a5e', '#8d7d55'], '#': ['#8d8578', '#7f776a'],
  '~': ['#3e6f8e', '#38657f'], 'M': ['#7b7468', '#6e675c'] };

function drawTile(ctx, battle, x, y, time) {
  const px = OX + x * TILE, py = OY + y * TILE;
  const glyph = battle.terrain[y][x];
  const [a, b] = GROUND[glyph];
  ctx.fillStyle = (x + y) % 2 ? a : b;
  ctx.fillRect(px, py, TILE, TILE);
  const r = hash2(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.fillRect(px + 6 + r * 44, py + 8 + ((r * 7) % 1) * 44, 5, 3);
  ctx.fillRect(px + 10 + ((r * 13) % 1) * 40, py + 34 + ((r * 3) % 1) * 20, 4, 3);

  if (glyph === '~' || glyph === '=') {
    ctx.fillStyle = glyph === '~' ? '#3e6f8e' : '#38657f';
    if (glyph === '=') ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(190,225,245,0.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18, off = Math.sin(time / 700 + x + i * 2) * 4;
      ctx.beginPath(); ctx.moveTo(px + 8 + off, wy);
      ctx.quadraticCurveTo(px + 22 + off, wy - 5, px + 36 + off, wy);
      ctx.quadraticCurveTo(px + 48 + off, wy + 5, px + 58 + off, wy); ctx.stroke();
    }
  }
  if (glyph === '=') { // bridge planks + rails
    ctx.fillStyle = '#9a7a4e'; ctx.fillRect(px, py + 10, TILE, TILE - 20);
    ctx.fillStyle = '#7d5f39';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 4 + i * 16, py + 10, 3, TILE - 20);
    ctx.fillRect(px, py + 8, TILE, 5); ctx.fillRect(px, py + TILE - 13, TILE, 5);
  }
  if (glyph === 'R') {
    ctx.fillStyle = 'rgba(120,96,60,0.5)';
    ctx.fillRect(px, py + 24, TILE, 16);
    ctx.fillStyle = 'rgba(90,70,44,0.55)';
    ctx.fillRect(px + 8 + r * 40, py + 28, 7, 3); ctx.fillRect(px + 20 + r * 30, py + 36, 6, 3);
  }
  if (glyph === 'T') {
    for (const [tx, ty, s] of [[20, 40, 1], [42, 34, 0.8], [31, 50, 0.65]]) {
      ctx.fillStyle = '#5a4230'; ctx.fillRect(px + tx - 2, py + ty, 4, 9 * s);
      ctx.fillStyle = '#2f5527';
      ctx.beginPath(); ctx.moveTo(px + tx, py + ty - 30 * s);
      ctx.lineTo(px + tx - 13 * s, py + ty + 2); ctx.lineTo(px + tx + 13 * s, py + ty + 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3c6b31';
      ctx.beginPath(); ctx.moveTo(px + tx, py + ty - 30 * s);
      ctx.lineTo(px + tx - 8 * s, py + ty - 6 * s); ctx.lineTo(px + tx + 8 * s, py + ty - 6 * s);
      ctx.closePath(); ctx.fill();
    }
  }
  if (glyph === '^' || glyph === 'M') {
    const tall = glyph === 'M' ? 1.25 : 0.8;
    ctx.fillStyle = glyph === 'M' ? '#6e675c' : '#7d6c48';
    ctx.beginPath(); ctx.moveTo(px + 8, py + 54); ctx.lineTo(px + 32, py + 54 - 40 * tall);
    ctx.lineTo(px + 56, py + 54); ctx.closePath(); ctx.fill();
    ctx.fillStyle = glyph === 'M' ? '#8a8274' : '#97855c';
    ctx.beginPath(); ctx.moveTo(px + 32, py + 54 - 40 * tall); ctx.lineTo(px + 56, py + 54);
    ctx.lineTo(px + 32, py + 54); ctx.closePath(); ctx.fill();
    if (glyph === 'M') {
      ctx.fillStyle = '#e9e4d8';
      ctx.beginPath(); ctx.moveTo(px + 32, py + 4); ctx.lineTo(px + 24, py + 18);
      ctx.lineTo(px + 29, py + 15); ctx.lineTo(px + 33, py + 20); ctx.lineTo(px + 40, py + 18);
      ctx.closePath(); ctx.fill();
    }
  }
  if (glyph === '#') {
    ctx.strokeStyle = '#5d564b'; ctx.lineWidth = 3;
    ctx.strokeRect(px + 5, py + 5, TILE - 10, TILE - 10);
    ctx.fillStyle = '#6b6357';
    for (const [cx, cy] of [[5, 5], [TILE - 15, 5], [5, TILE - 15], [TILE - 15, TILE - 15]])
      ctx.fillRect(px + cx, py + cy, 10, 10);
    ctx.fillStyle = 'rgba(232,179,75,0.85)';
    ctx.beginPath(); ctx.arc(px + 32, py + 32, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(30,22,14,0.35)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// ---------- units ----------
// One silhouette per class: cloak in side colour, class trim, weapon in hand.
function drawUnit(ctx, unit, cx, cy, time, opts = {}) {
  const cls = CLASSES[unit.cls];
  const side = unit.side === 'player' ? PLAYER : ENEMY;
  const bob = opts.still ? 0 : Math.sin(time / 480 + unit.id * 1.7) * 1.6;
  const s = unit.cls === 'warlord' ? 1.18 : unit.cls === 'brute' ? 1.1 : 1;
  ctx.save();
  ctx.translate(cx + (opts.dx || 0), cy + bob + (opts.dy || 0));
  ctx.scale(s, s);
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  // shadow + side ring
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 24, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = side; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 24, 18, 7, 0, 0, Math.PI * 2); ctx.stroke();
  const mounted = unit.cls === 'cavalier' || unit.cls === 'lancer';
  if (mounted) { // horse body, neck, legs, tail
    ctx.fillStyle = '#6b4a33';
    ctx.beginPath(); ctx.ellipse(-2, 12, 20, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(12, 8); ctx.lineTo(24, -6); ctx.lineTo(29, -2); ctx.lineTo(19, 12);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(-16, 16, 5, 12); ctx.fillRect(8, 16, 5, 12);
    ctx.strokeStyle = '#4a3222'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-21, 8); ctx.quadraticCurveTo(-28, 16, -25, 26); ctx.stroke();
    ctx.fillStyle = side; ctx.fillRect(-10, 2, 16, 9); // saddle cloth
  }
  const baseY = mounted ? 4 : 22;
  // cloak / body
  ctx.fillStyle = unit.acted && opts.greyActed ? '#6f6a60' : side;
  ctx.beginPath();
  ctx.moveTo(-11, baseY); ctx.quadraticCurveTo(-12, baseY - 22, -6, baseY - 30);
  ctx.lineTo(6, baseY - 30); ctx.quadraticCurveTo(12, baseY - 22, 11, baseY);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = cls.hue; // chest trim in class colour
  ctx.beginPath(); ctx.moveTo(-6, baseY - 30); ctx.lineTo(6, baseY - 30);
  ctx.lineTo(3, baseY - 14); ctx.lineTo(-3, baseY - 14); ctx.closePath(); ctx.fill();
  // head + helm/hood
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath(); ctx.arc(0, baseY - 37, 7.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = cls.hue;
  if (['knight', 'warlord', 'brute'].includes(unit.cls)) {
    ctx.beginPath(); ctx.arc(0, baseY - 39, 8.5, Math.PI, 0); ctx.fill();
    ctx.fillRect(-8.5, baseY - 40, 17, 3);
    if (unit.cls === 'warlord') { // crown spikes
      ctx.fillStyle = GOLD;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.moveTo(i * 6 - 3, baseY - 46); ctx.lineTo(i * 6, baseY - 56);
        ctx.lineTo(i * 6 + 3, baseY - 46); ctx.closePath(); ctx.fill();
      }
    }
  } else {
    ctx.beginPath(); ctx.moveTo(-8, baseY - 34); ctx.quadraticCurveTo(0, baseY - 50, 8, baseY - 34);
    ctx.quadraticCurveTo(0, baseY - 40, -8, baseY - 34); ctx.fill();
  }
  // weapon, held to the right
  ctx.strokeStyle = '#d9d3c3'; ctx.fillStyle = '#d9d3c3'; ctx.lineWidth = 3;
  const wy = baseY - 20;
  const w = unit.weapon;
  if (w === 'sword' || w === 'axe' || w === 'dagger') {
    ctx.beginPath(); ctx.moveTo(10, wy + 6); ctx.lineTo(22, wy - 12); ctx.stroke();
    if (w === 'axe') { ctx.fillStyle = '#b9b2a0'; ctx.beginPath();
      ctx.moveTo(22, wy - 14); ctx.quadraticCurveTo(30, wy - 6, 24, wy + 2);
      ctx.lineTo(19, wy - 4); ctx.closePath(); ctx.fill(); }
    ctx.strokeStyle = GOLD; ctx.beginPath(); ctx.moveTo(7, wy + 1); ctx.lineTo(13, wy + 8); ctx.stroke();
  } else if (w === 'spear' || w === 'lance') {
    ctx.strokeStyle = '#8a6c44'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(8, wy + 14); ctx.lineTo(20, wy - 24); ctx.stroke();
    ctx.fillStyle = '#d9d3c3';
    ctx.beginPath(); ctx.moveTo(20, wy - 30); ctx.lineTo(16, wy - 20); ctx.lineTo(23, wy - 19);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = side; // pennant
    ctx.beginPath(); ctx.moveTo(19, wy - 22); ctx.lineTo(30, wy - 18); ctx.lineTo(19, wy - 14);
    ctx.closePath(); ctx.fill();
  } else if (w === 'bow') {
    ctx.strokeStyle = '#8a6c44'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(14, wy - 4, 15, -1.15, 1.15); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,235,220,0.8)'; ctx.lineWidth = 1;
    const ex = 14 + 15 * Math.cos(1.15), ey = 15 * Math.sin(1.15);
    ctx.beginPath(); ctx.moveTo(ex, wy - 4 - ey); ctx.lineTo(ex, wy - 4 + ey); ctx.stroke();
  } else { // staff weapons: ember / hex / light orb
    ctx.strokeStyle = '#6b4a33'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(10, wy + 14); ctx.lineTo(17, wy - 18); ctx.stroke();
    const glow = 0.75 + Math.sin(time / 300 + unit.id) * 0.25;
    ctx.fillStyle = w === 'ember' ? '#ff8a4d' : w === 'hex' ? '#b48ce0' : '#ffe9a3';
    ctx.globalAlpha *= glow;
    ctx.beginPath(); ctx.arc(18, wy - 23, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = opts.alpha !== undefined ? opts.alpha : 1;
    if (w === 'light') { ctx.fillStyle = '#fff6d8'; ctx.fillRect(15.5, wy - 30, 5, 14);
      ctx.fillRect(11, wy - 26, 14, 5); }
  }
  if (unit.cls === 'knight' || unit.cls === 'warlord') { // shield
    ctx.fillStyle = '#8d8578'; ctx.strokeStyle = GOLD; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-18, wy - 8); ctx.lineTo(-6, wy - 8); ctx.lineTo(-6, wy + 6);
    ctx.quadraticCurveTo(-12, wy + 13, -18, wy + 6); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
  // HP bar + number (unscaled, above the head)
  if (!opts.noHp) {
    const bw = 44, bx = cx - bw / 2, by = cy - 46 * s;
    ctx.fillStyle = 'rgba(16,12,8,0.78)'; rr(ctx, bx - 2, by - 2, bw + 4, 13, 4); ctx.fill();
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = frac > 0.5 ? '#7fc46a' : frac > 0.25 ? '#e8b34b' : '#d8433c';
    if (frac > 0) { rr(ctx, bx, by, bw * frac, 9, 3); ctx.fill(); }
    text(ctx, String(unit.hp), cx, by + 5, 10, '#fff', 'center', '700');
  }
}

// ---------- board ----------
function drawBoard(ctx, state, time) {
  const { battle } = state;
  ctx.save();
  if (state.shake > 0) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  ctx.fillStyle = '#1c140e';
  rr(ctx, OX - 8, OY - 8, COLS * TILE + 16, ROWS * TILE + 16, 10); ctx.fill();
  ctx.strokeStyle = EDGE; ctx.lineWidth = 2;
  rr(ctx, OX - 8, OY - 8, COLS * TILE + 16, ROWS * TILE + 16, 10); ctx.stroke();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, battle, x, y, time);

  const tint = (x, y, fill, stroke) => {
    ctx.fillStyle = fill; ctx.fillRect(OX + x * TILE + 2, OY + y * TILE + 2, TILE - 4, TILE - 4);
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2;
      ctx.strokeRect(OX + x * TILE + 2, OY + y * TILE + 2, TILE - 4, TILE - 4); }
  };
  if (state.showThreat && state.threat) {
    for (const k of state.threat) { const [x, y] = k.split(',').map(Number);
      tint(x, y, 'rgba(216,67,60,0.20)'); }
  }
  if (state.reach) {
    for (const node of state.reach.values())
      tint(node.x, node.y, 'rgba(84,156,255,0.34)', 'rgba(160,205,255,0.75)');
  }
  if (state.pathPreview && state.pathPreview.length > 1) {
    ctx.fillStyle = 'rgba(255,244,200,0.95)';
    for (const p of state.pathPreview.slice(1)) {
      const { cx, cy } = tileCenter(p.x, p.y);
      ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (const t of state.targets || []) {
    const pulse = 3 + Math.sin(time / 180) * 1.6;
    ctx.strokeStyle = state.mode === 'mend' ? '#8fe3a0' : '#ff5a4d'; ctx.lineWidth = 3;
    ctx.strokeRect(OX + t.x * TILE + pulse, OY + t.y * TILE + pulse,
                   TILE - pulse * 2, TILE - pulse * 2);
  }
  if (state.selected) {
    const u = state.animUnit && state.animUnit.id === state.selected.id ? state.animPos : state.selected;
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.strokeRect(OX + u.x * TILE + 1, OY + u.y * TILE + 1, TILE - 2, TILE - 2);
  }
  if (state.cursor) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2;
    const px = OX + state.cursor.x * TILE, py = OY + state.cursor.y * TILE, c = 13;
    for (const [sx, sy, dx, dy] of [[0,0,1,1],[TILE,0,-1,1],[0,TILE,1,-1],[TILE,TILE,-1,-1]]) {
      ctx.beginPath(); ctx.moveTo(px + sx + dx * c, py + sy); ctx.lineTo(px + sx, py + sy);
      ctx.lineTo(px + sx, py + sy + dy * c); ctx.stroke();
    }
  }
  const sorted = [...battle.units].filter((u) => u.alive).sort((a, b) => a.y - b.y);
  for (const unit of sorted) {
    let { cx, cy } = tileCenter(unit.x, unit.y);
    let dx = 0, dy = 0;
    if (state.animUnit && state.animUnit.id === unit.id && state.animPos) {
      cx = state.animPos.cx; cy = state.animPos.cy;
    }
    if (state.lunge && state.lunge.id === unit.id) { dx = state.lunge.dx; dy = state.lunge.dy; }
    if (state.flash && state.flash.id === unit.id && state.flash.until > time) {
      ctx.fillStyle = 'rgba(255,80,60,0.45)';
      ctx.beginPath(); ctx.arc(cx, cy, 30, 0, Math.PI * 2); ctx.fill();
    }
    drawUnit(ctx, unit, cx, cy, time, { dx, dy, greyActed: battle.phase === 'player' });
  }
  // projectiles / spell bolts
  for (const p of state.projectiles) {
    const t = Math.min(1, (time - p.t0) / p.dur);
    const x = p.x0 + (p.x1 - p.x0) * t, y = p.y0 + (p.y1 - p.y0) * t - Math.sin(t * Math.PI) * p.arc;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(x, y, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = p.color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - (p.x1 - p.x0) * 0.06, y + Math.cos(t * Math.PI) * p.arc * 0.12);
    ctx.lineTo(x, y); ctx.stroke();
  }
  for (const p of state.particles) {
    const age = (time - p.t0) / p.dur; if (age > 1) continue;
    ctx.globalAlpha = 1 - age; ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x + p.vx * age * 46, p.y + p.vy * age * 46 - age * 18,
                             p.r * (1 - age * 0.5), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floaters) {
    const age = (time - f.t0) / 1150; if (age > 1) continue;
    ctx.globalAlpha = 1 - age * age;
    text(ctx, f.text, f.x, f.y - age * 52, f.size || 24, f.color, 'center', '800');
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

// ---------- command panel ----------
function statRow(ctx, label, value, max, x, y, w, color) {
  text(ctx, label, x, y, 14, DIM, 'left', '700');
  ctx.fillStyle = '#3a2c1c'; rr(ctx, x + 44, y - 6, w, 12, 4); ctx.fill();
  ctx.fillStyle = color; rr(ctx, x + 44, y - 6, w * Math.min(1, value / max), 12, 4); ctx.fill();
  text(ctx, String(value), x + 52 + w, y, 15, INK, 'left', '700');
}

function unitCard(ctx, battle, unit, x, y, w) {
  const cls = CLASSES[unit.cls];
  const ground = terrainAt(battle, unit.x, unit.y);
  ctx.fillStyle = PANEL; rr(ctx, x, y, w, 196, 10); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? PLAYER : ENEMY; ctx.lineWidth = 2;
  rr(ctx, x, y, w, 196, 10); ctx.stroke();
  drawUnit(ctx, unit, x + 52, y + 58, performance.now(), { still: true, noHp: true });
  text(ctx, unit.name, x + 96, y + 30, 25, INK, 'left', '800');
  text(ctx, cls.title + ' · ' + ground.name +
       (ground.def ? ` (+${ground.def} DEF)` : '') +
       (ground.avoid ? ` (+${ground.avoid} avoid)` : ''),
       x + 96, y + 58, 15, DIM);
  text(ctx, unit.acted ? 'Already acted' : unit.side === 'player' ? 'Ready to act' : 'Enemy',
       x + 96, y + 80, 14, unit.acted ? '#9a8563' : GOLD, 'left', '700');
  const bx = x + 20, bw = 150;
  statRow(ctx, 'HP', unit.hp, unit.maxHp, bx, y + 112, bw, '#7fc46a');
  text(ctx, '/ ' + unit.maxHp, bx + 230, y + 112, 14, DIM);
  statRow(ctx, 'ATK', unit.atk, 16, bx, y + 136, bw, '#e06c4f');
  statRow(ctx, 'DEF', unit.def + ground.def, 12, bx + 235, y + 136, 90, '#6a9fd8');
  statRow(ctx, 'MOV', unit.mov, 8, bx, y + 160, bw, '#e8b34b');
  text(ctx, `RNG ${unit.rng[0]}-${unit.rng[1]}`, bx + 235, y + 160, 15, INK, 'left', '700');
  wrap(ctx, cls.blurb, x + 20, y + 184, w - 40, 14, '#b7a37e', 17);
  return y + 206;
}

function forecastCard(ctx, fc, x, y, w) {
  ctx.fillStyle = '#2e1c14'; rr(ctx, x, y, w, 158, 10); ctx.fill();
  ctx.strokeStyle = '#c0453e'; ctx.lineWidth = 2; rr(ctx, x, y, w, 158, 10); ctx.stroke();
  text(ctx, '⚔  ' + fc.attacker.name + '  →  ' + fc.defender.name, x + 18, y + 26, 20, INK, 'left', '800');
  const line = (label, val, yy, color = INK) => {
    text(ctx, label, x + 18, yy, 15, DIM); text(ctx, val, x + w - 18, yy, 16, color, 'right', '700');
  };
  line('Damage', fc.dmg + (fc.kills ? '  — lethal!' : ''), y + 56, fc.kills ? '#ff8a6a' : INK);
  line('Hit chance', fc.hit + '%', y + 80);
  line('Critical', fc.crit + '%  (×1.5)', y + 104);
  if (fc.splash.length) line('Splash', fc.splash.map((s) => s.unit.name + ' −' + s.dmg).join(', '), y + 128, '#ffb27a');
  else if (fc.counter) line('Counterattack', fc.counter.dmg + ' dmg · ' + fc.counter.hit + '%', y + 128, '#ff9a8a');
  else line('Counterattack', fc.kills ? 'none — target falls' : 'none (out of range)', y + 128, '#8fe3a0');
  if (fc.counter && fc.splash.length)
    text(ctx, 'Counter: ' + fc.counter.dmg + ' dmg · ' + fc.counter.hit + '%', x + 18, y + 148, 14, '#ff9a8a');
  return y + 168;
}

function drawPanel(ctx, state, time) {
  const { battle } = state;
  const x = PX, w = PW;
  text(ctx, battle.mission.name, x, 34, 26, INK, 'left', '800');
  text(ctx, battle.mission.objective + '  ·  ' + (battle.difficulty === 'hard' ? 'Hard' : 'Normal'),
       x, 62, 15, DIM);
  const phase = battle.phase === 'player' ? 'YOUR TURN' : 'ENEMY TURN';
  ctx.fillStyle = battle.phase === 'player' ? '#2c5a4c' : '#6e2a26';
  rr(ctx, x, 78, 196, 34, 8); ctx.fill();
  text(ctx, phase, x + 98, 96, 17, '#fff', 'center', '800');
  text(ctx, 'Turn ' + battle.turn, x + 216, 96, 20, GOLD, 'left', '800');
  text(ctx, '⚑ ' + living(battle, 'player').length + '   ☠ ' + living(battle, 'enemy').length,
       x + w, 96, 17, DIM, 'right', '700');

  let y = 126;
  if (state.forecast) y = forecastCard(ctx, state.forecast, x, y, w);
  else if (state.focusUnit && state.focusUnit.alive) y = unitCard(ctx, battle, state.focusUnit, x, y, w);
  else {
    ctx.fillStyle = PANEL; rr(ctx, x, y, w, 196, 10); ctx.fill();
    ctx.strokeStyle = EDGE; rr(ctx, x, y, w, 196, 10); ctx.stroke();
    text(ctx, 'Command', x + 20, y + 32, 21, INK, 'left', '800');
    wrap(ctx, 'Select a green-banner unit to see where it can move (blue) ' +
      'and whom it can strike. Forest and forts protect; hills stretch ' +
      'ranged weapons; the river only yields at the bridge.',
      x + 20, y + 62, w - 40, 15, DIM, 20);
    y += 206;
  }

  // action buttons for the selected unit / forecast confirmation
  const bw = (w - 16) / 2;
  if (state.forecast) {
    button(ctx, state, 'confirm', x, y, bw, 46, '⚔ Strike!', { primary: true, size: 19 });
    button(ctx, state, 'back', x + bw + 16, y, bw, 46, '← Back');
    y += 58;
  } else if (state.mode === 'action' && state.selected) {
    const canHit = state.targets.length > 0;
    const mend = state.selected.ability === 'mend';
    button(ctx, state, 'attack', x, y, bw, 46,
           mend && state.mendTargets.length ? '✚ Mend ally' : '⚔ Attack',
           { primary: true, disabled: !canHit && !(mend && state.mendTargets.length) });
    button(ctx, state, 'wait', x + bw + 16, y, bw, 46, 'Wait');
    y += 58;
    button(ctx, state, 'undo', x, y, w, 38, '↩ Undo move (Esc)', { size: 15 });
    y += 50;
  } else if (state.mode === 'target' || state.mode === 'mend') {
    text(ctx, state.mode === 'mend' ? 'Choose an ally to mend' : 'Choose a target — forecast first',
         x + w / 2, y + 16, 16, GOLD, 'center', '700');
    button(ctx, state, 'back', x, y + 34, w, 38, '← Back', { size: 15 });
    y += 84;
  }

  const endReady = battle.phase === 'player' && !state.busy && !battle.over;
  button(ctx, state, 'endturn', x, 646, w, 50,
         battle.phase === 'player' ? 'End Turn  (E)' : 'Enemy is moving…',
         { primary: endReady, disabled: !endReady, size: 19 });
  button(ctx, state, 'threat', x, 706, bw, 38,
         (state.showThreat ? '◉' : '◎') + ' Enemy threat (T)', { size: 14 });
  button(ctx, state, 'menu', x + bw + 16, 706, bw, 38, '☰ Menu (Esc)', { size: 14 });

  // battle log, newest last, above the buttons
  const logY = 636;
  ctx.fillStyle = 'rgba(20,14,9,0.65)'; rr(ctx, x, logY - 118, w, 112, 8); ctx.fill();
  state.log.slice(-5).forEach((line, i) =>
    text(ctx, line, x + 14, logY - 96 + i * 21, 14, i === 4 ? INK : DIM, 'left', '500'));
}

// ---------- screens ----------
function backdrop(ctx, time) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2b1f16'); g.addColorStop(0.55, '#1d150f'); g.addColorStop(1, '#120d09');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // distant peaks + drifting embers
  ctx.fillStyle = '#241a12';
  ctx.beginPath(); ctx.moveTo(0, 560);
  for (const [mx, my] of [[140, 400], [300, 520], [470, 360], [660, 510], [850, 390], [1030, 520], [1180, 420], [1280, 500]])
    ctx.lineTo(mx, my);
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 46; i++) {
    const ex = (hash2(i, 7) * W + time / (26 + i % 5 * 9)) % W;
    const ey = H - ((hash2(i, 13) * H + time / (14 + i % 4 * 6)) % H);
    ctx.globalAlpha = 0.25 + hash2(i, 3) * 0.6;
    ctx.fillStyle = i % 3 ? '#ff9a4d' : '#ffd27a';
    ctx.beginPath(); ctx.arc(ex, ey, 1.6 + hash2(i, 5) * 2.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawTitle(ctx, state, time) {
  backdrop(ctx, time);
  text(ctx, '⚑', W / 2, 86, 44, GOLD, 'center');
  text(ctx, 'EMBER BANNER', W / 2, 152, 84, INK, 'center', '800');
  text(ctx, 'A turn-based tactics game of fords, pines and one ash-black keep',
       W / 2, 204, 21, DIM, 'center', '500');
  // hero units flanking the title
  const heroes = ['knight', 'archer', 'mage', 'cavalier', 'cleric', 'spearman'];
  heroes.forEach((cls, i) => {
    const unit = { id: i + 1, cls, side: i % 2 ? 'enemy' : 'player', hp: 1, maxHp: 1,
                   weapon: CLASSES[cls].weapon, acted: false };
    drawUnit(ctx, unit, 190 + i * 180, 292, time, { noHp: true });
  });
  // mission cards
  MISSIONS.forEach((m, i) => {
    const x = 130 + i * 360, y = 368, w = 320, h = 150;
    const chosen = state.missionIndex === i;
    ctx.fillStyle = chosen ? '#3d2a18' : 'rgba(36,26,18,0.92)';
    rr(ctx, x, y, w, h, 12); ctx.fill();
    ctx.strokeStyle = chosen ? GOLD : EDGE; ctx.lineWidth = chosen ? 3 : 1.5;
    rr(ctx, x, y, w, h, 12); ctx.stroke();
    text(ctx, m.name, x + 20, y + 34, 22, INK, 'left', '800');
    text(ctx, '🎯 ' + m.objective + '   ·   par ' + m.par + ' turns', x + 20, y + 64, 15, GOLD);
    wrap(ctx, m.intro, x + 20, y + 92, w - 40, 14, DIM, 19);
    state.buttons.push({ id: 'mission' + i, x, y, w, h });
  });
  const bw = 250;
  button(ctx, state, 'difficulty', W / 2 - bw - 12, 548, bw, 48,
         'Difficulty: ' + (state.difficulty === 'hard' ? 'Hard' : 'Normal'), { size: 18 });
  button(ctx, state, 'start', W / 2 + 12, 548, bw, 48, '⚔  To Battle!', { primary: true, size: 20 });
  wrap(ctx, 'How to play — click a unit: blue tiles are its move, red rings its targets. ' +
    'Move, then Attack, Mend or Wait; the forecast shows damage, hit chance and the ' +
    'counterattack before you commit. Terrain matters: forest and forts protect, hills ' +
    'extend ranged weapons, forts heal their garrison. Keys: arrows/WASD cursor, Enter ' +
    'select, E end turn, T enemy threat, Esc menu, M mute. Win within 25 turns, before dusk. ' +
    'Three missions, six classes, ' +
    'one warlord. Sound on for steel and ember.',
    190, 640, 900, 16, '#b7a37e', 23);
}

function drawOverlay(ctx, state, time) {
  const { battle } = state;
  ctx.fillStyle = 'rgba(10,7,5,0.72)'; ctx.fillRect(0, 0, W, H);
  const cx = W / 2;
  if (state.screen === 'intro') {
    text(ctx, battle.mission.name, cx, 250, 52, INK, 'center', '800');
    text(ctx, '🎯 ' + battle.mission.objective, cx, 306, 22, GOLD, 'center', '700');
    wrap(ctx, battle.mission.intro, cx - 340, 356, 680, 19, DIM, 27);
    button(ctx, state, 'begin', cx - 130, 480, 260, 54, 'Begin  (Enter)', { primary: true, size: 20 });
  } else if (state.screen === 'pause') {
    text(ctx, 'Paused', cx, 250, 56, INK, 'center', '800');
    button(ctx, state, 'resume', cx - 150, 330, 300, 52, 'Resume', { primary: true, size: 19 });
    button(ctx, state, 'restart', cx - 150, 396, 300, 52, 'Restart mission', { size: 19 });
    button(ctx, state, 'quit', cx - 150, 462, 300, 52, 'Abandon to title', { size: 19 });
    button(ctx, state, 'mute', cx - 150, 528, 300, 52,
           state.muted ? '🔇 Sound: off (M)' : '🔊 Sound: on (M)', { size: 19 });
  } else if (state.screen === 'end') {
    const win = battle.over === 'victory';
    const score = missionScore(battle);
    text(ctx, win ? '⚑  VICTORY' : '☠  DEFEAT', cx, 196, 72, win ? GOLD : '#d86a5f', 'center', '800');
    text(ctx, win ? battle.mission.name + ' is yours. The banner still flies.'
                  : 'The banner falls at ' + battle.mission.name + '. Regroup and try again.',
         cx, 256, 20, DIM, 'center', '500');
    if (win) {
      text(ctx, score.grade, cx, 356, 110, GOLD, 'center', '800');
      text(ctx, 'grade', cx, 424, 16, DIM, 'center');
    }
    const rows = [
      ['Turns taken', battle.turn + '  (par ' + battle.mission.par + ')'],
      ['Enemies defeated', String(battle.kills)],
      ['Allies standing', living(battle, 'player').length + ' of ' + battle.mission.player.length],
      ['Score', String(score.total)],
    ];
    rows.forEach(([label, val], i) => {
      text(ctx, label, cx - 190, 478 + i * 34, 18, DIM);
      text(ctx, val, cx + 190, 478 + i * 34, 18, INK, 'right', '700');
    });
    const next = state.missionIndex < MISSIONS.length - 1;
    if (win && next) {
      button(ctx, state, 'next', cx - 420, 640, 270, 54, 'Next mission →', { primary: true, size: 19 });
      button(ctx, state, 'restart', cx - 135, 640, 270, 54, 'Replay mission', { size: 19 });
      button(ctx, state, 'quit', cx + 150, 640, 270, 54, 'Title screen', { size: 19 });
    } else {
      button(ctx, state, 'restart', cx - 290, 640, 270, 54,
             win ? 'Replay mission' : 'Try again', { primary: true, size: 19 });
      button(ctx, state, 'quit', cx + 20, 640, 270, 54, 'Title screen', { size: 19 });
    }
  }
}

export function render(ctx, state, time) {
  state.buttons = [];
  ctx.clearRect(0, 0, W, H);
  if (state.screen === 'title') { drawTitle(ctx, state, time); return; }
  backdrop(ctx, time);
  const { battle } = state;
  text(ctx, '⚑ EMBER BANNER', 24, 34, 27, INK, 'left', '800');
  text(ctx, state.hint || '', 24, 66, 16, DIM);
  drawBoard(ctx, state, time);
  drawPanel(ctx, state, time);
  text(ctx, 'Click unit → move → attack / mend / wait · E end turn · T threat · Esc menu · M ' +
            (state.muted ? 'unmute' : 'mute'),
       24, 716, 15, '#9a8563');
  if (state.banner && state.banner.until > time) {
    const age = 1 - (state.banner.until - time) / state.banner.dur;
    ctx.globalAlpha = Math.min(1, age * 4, (1 - age) * 4 + 0.2);
    ctx.fillStyle = state.banner.color;
    rr(ctx, 150, 356, 560, 76, 12); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; rr(ctx, 150, 356, 560, 76, 12); ctx.stroke();
    text(ctx, state.banner.text, 430, 395, 36, '#fff', 'center', '800');
    ctx.globalAlpha = 1;
  }
  if (['intro', 'pause', 'end'].includes(state.screen)) drawOverlay(ctx, state, time);
}
