// Ember Banner — game flow: screens, selection, movement and combat
// animation, the enemy phase, keyboard/mouse input, screenshot scenes and
// the scripted autotest. Rules live in engine.js, drawing in render.js.

import { CLASSES, COLS, ROWS } from './config.js';
import { checkEnd, createBattle, forecast, key, living, mendTargetsFrom,
         reachableTiles, resolveAttack, resolveMend, startPhase, targetsFrom,
         terrainAt, threatTiles, unitAt } from './engine.js';
import { planUnit } from './ai.js';
import { isMuted, setMuted, sfx, weaponSfx } from './audio.js';
import { H, OX, OY, TILE, W, render, tileCenter } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1);

const state = {
  screen: 'title', missionIndex: 0, difficulty: 'normal',
  battle: null, mode: 'idle', selected: null, focusUnit: null,
  reach: null, targets: [], mendTargets: [], forecast: null,
  cursor: { x: 1, y: 4 }, mouse: { x: -99, y: -99 }, buttons: [],
  log: [], hint: '', showThreat: false, threat: null,
  floaters: [], particles: [], projectiles: [],
  animUnit: null, animPos: null, lunge: null, flash: null,
  shake: 0, banner: null, busy: false, muted: false,
  preMove: null, pathPreview: null,
};

function fit() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = Math.floor(W * scale) + 'px';
  canvas.style.height = Math.floor(H * scale) + 'px';
}
addEventListener('resize', fit); fit();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function say(line) {
  state.log.push(line);
  if (state.log.length > 30) state.log.shift();
  statusEl.textContent = line;
}
function banner(text, color = 'rgba(44,90,76,0.92)', dur = 1300) {
  state.banner = { text, color, dur, until: performance.now() + dur };
}
function floater(x, y, text, color, size = 24) {
  state.floaters.push({ x, y, text, color, size, t0: performance.now() });
}
function burst(cx, cy, color, n = 16, speed = 1) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = (0.4 + Math.random()) * speed;
    state.particles.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.4,
      r: 2.5 + Math.random() * 3.5, color, t0: performance.now(), dur: 550 + Math.random() * 350 });
  }
}

// ---------- battle setup ----------
function startMission(index, { intro = true } = {}) {
  state.missionIndex = index;
  state.battle = createBattle(index, state.difficulty, seed);
  state.screen = intro ? 'intro' : 'battle';
  state.mode = 'idle'; state.selected = null; state.focusUnit = null;
  state.reach = null; state.targets = []; state.forecast = null;
  state.log = []; state.showThreat = false; state.threat = null;
  state.hint = state.battle.mission.objective + ' — your move, commander.';
  say(state.battle.mission.name + ': ' + state.battle.mission.objective + '.');
}

function refreshThreat() {
  state.threat = new Set();
  for (const foe of living(state.battle, 'enemy'))
    for (const k of threatTiles(state.battle, foe)) state.threat.add(k);
}

// ---------- selection & actions ----------
function selectUnit(unit) {
  state.selected = unit;
  state.focusUnit = unit;
  state.mode = 'move';
  state.reach = reachableTiles(state.battle, unit);
  state.targets = targetsFrom(state.battle, unit);
  state.mendTargets = mendTargetsFrom(state.battle, unit);
  state.forecast = null;
  state.hint = unit.name + ' — blue tiles: move. Click a red-ringed foe to strike from here.';
  sfx.select();
}

function clearSelection() {
  state.selected = null; state.mode = 'idle'; state.reach = null;
  state.targets = []; state.mendTargets = []; state.forecast = null;
  state.pathPreview = null;
}

async function animateMove(unit, path) {
  if (path.length < 2) return;
  state.animUnit = unit;
  for (let i = 1; i < path.length; i++) {
    const a = tileCenter(path[i - 1].x, path[i - 1].y);
    const b = tileCenter(path[i].x, path[i].y);
    const t0 = performance.now(), dur = 150;
    sfx.move();
    await new Promise((done) => {
      const step = () => {
        const t = Math.min(1, (performance.now() - t0) / dur);
        state.animPos = { cx: a.cx + (b.cx - a.cx) * t,
                          cy: a.cy + (b.cy - a.cy) * t - Math.sin(t * Math.PI) * 7,
                          x: path[i].x, y: path[i].y };
        if (t < 1) requestAnimationFrame(step); else done();
      };
      step();
    });
  }
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
  unit.movedTiles = path.length - 1;
  state.animUnit = null; state.animPos = null;
}

async function moveSelectedTo(node) {
  const unit = state.selected;
  state.preMove = { x: unit.x, y: unit.y };
  state.busy = true;
  state.reach = null; state.pathPreview = null;
  await animateMove(unit, node.path);
  state.busy = false;
  state.mode = 'action';
  state.targets = targetsFrom(state.battle, unit);
  state.mendTargets = mendTargetsFrom(state.battle, unit);
  state.hint = unit.name + ' — Attack, Mend or Wait. Esc undoes the move.';
}

function undoMove() {
  const unit = state.selected;
  if (!unit || !state.preMove) return;
  unit.x = state.preMove.x; unit.y = state.preMove.y; unit.movedTiles = 0;
  state.preMove = null;
  sfx.cancel();
  selectUnit(unit);
}

async function playEvents(events) {
  for (const ev of events) {
    const at = ev.unit ? tileCenter(ev.unit.x, ev.unit.y) : null;
    if (ev.type === 'strike') {
      const a = tileCenter(ev.from.x, ev.from.y);
      const b = tileCenter(ev.to.x, ev.to.y);
      weaponSfx(ev.from.weapon);
      if (ev.from.rng[1] > 1 || Math.abs(ev.from.x - ev.to.x) + Math.abs(ev.from.y - ev.to.y) > 1) {
        state.projectiles.push({ x0: a.cx + 14, y0: a.cy - 24, x1: b.cx, y1: b.cy - 14,
          arc: ev.from.weapon === 'bow' ? 46 : 12, r: ev.from.weapon === 'bow' ? 3.5 : 6,
          color: ev.from.weapon === 'ember' ? '#ff8a4d' : ev.from.weapon === 'hex' ? '#b48ce0'
               : ev.from.weapon === 'light' ? '#ffe9a3' : '#e8e2d0',
          t0: performance.now(), dur: 300 });
        await sleep(310);
        state.projectiles = [];
      } else {
        const dx = Math.sign(ev.to.x - ev.from.x) * 20, dy = Math.sign(ev.to.y - ev.from.y) * 14;
        state.lunge = { id: ev.from.id, dx, dy };
        await sleep(150);
        state.lunge = { id: ev.from.id, dx: 0, dy: 0 };
        await sleep(90);
        state.lunge = null;
      }
    } else if (ev.type === 'damage') {
      state.flash = { id: ev.unit.id, until: performance.now() + 260 };
      state.shake = ev.kind === 'splash' ? 4 : 7;
      floater(at.cx, at.cy - 34, '−' + ev.amount,
              ev.unit.side === 'player' ? '#ff9a8a' : '#ffd27a', ev.kind === 'splash' ? 20 : 27);
      burst(at.cx, at.cy - 12, ev.kind === 'splash' ? '#ff8a4d' : '#e8d9b0', 13);
      sfx.hurt();
      say(ev.unit.name + ' takes ' + ev.amount + ' damage (' + ev.unit.hp + ' HP left).');
      await sleep(430);
      state.shake = 0;
    } else if (ev.type === 'miss') {
      floater(at.cx, at.cy - 34, 'MISS', '#cfe3f5', 21);
      say(ev.unit.name + ' evades — ' + ev.why + '!');
      sfx.miss();
      await sleep(400);
    } else if (ev.type === 'crit') {
      floater(at.cx, at.cy - 62, 'CRITICAL!', '#ffb27a', 22);
    } else if (ev.type === 'ward') {
      floater(at.cx, at.cy - 62, 'Ward halves it', '#ffe9a3', 17);
    } else if (ev.type === 'counter') {
      say(ev.unit.name + ' counterattacks!');
      await sleep(220);
    } else if (ev.type === 'death') {
      burst(at.cx, at.cy - 10, ev.unit.side === 'player' ? '#7fc4b0' : '#e06c4f', 26, 1.4);
      floater(at.cx, at.cy - 40, '✕ ' + ev.unit.name, '#fff', 22);
      say(ev.unit.name + ' falls!');
      sfx.death();
      await sleep(520);
    } else if (ev.type === 'mend') {
      floater(at.cx, at.cy - 36, '+' + ev.amount + ' HP', '#8fe3a0', 23);
      burst(at.cx, at.cy - 16, '#8fe3a0', 14, 0.7);
      say((ev.fort ? 'The fort mends ' : ev.from.name + ' mends ') + ev.unit.name +
          ' for ' + ev.amount + '.');
      sfx.mend();
      await sleep(430);
    } else if (ev.type === 'arrive') {
      floater(at.cx, at.cy - 36, 'Reinforcements!', '#ff9a8a', 20);
      say(ev.unit.name + ' rides in from the east!');
      await sleep(420);
    }
  }
}

async function finishUnitAction(unit) {
  unit.acted = true;
  clearSelection();
  state.focusUnit = unit.alive ? unit : null;
  if (checkEnd(state.battle)) return endMission();
  const ready = living(state.battle, 'player').filter((u) => !u.acted);
  state.hint = ready.length
    ? ready.length + ' unit' + (ready.length > 1 ? 's' : '') + ' still to move.'
    : 'All units acted — End Turn (E) when ready.';
  if (state.showThreat) refreshThreat();
}

async function confirmAttack() {
  const fc = state.forecast;
  if (!fc || state.busy) return;
  state.busy = true;
  state.forecast = null; state.targets = [];
  say(fc.attacker.name + ' attacks ' + fc.defender.name + '!');
  await playEvents(resolveAttack(state.battle, fc.attacker, fc.defender));
  state.busy = false;
  await finishUnitAction(fc.attacker);
}

async function confirmMend(ally) {
  const healer = state.selected;
  state.busy = true; state.targets = [];
  await playEvents(resolveMend(state.battle, healer, ally));
  state.busy = false;
  await finishUnitAction(healer);
}

function endMission() {
  state.screen = 'end';
  state.mode = 'idle'; clearSelection();
  if (state.battle.over === 'victory') { sfx.victory(); say('Victory!'); }
  else { sfx.defeat(); say('Defeat.'); }
}

// ---------- enemy phase ----------
async function enemyPhase() {
  const battle = state.battle;
  state.busy = true;
  clearSelection();
  banner('ENEMY TURN', 'rgba(110,42,38,0.92)');
  sfx.enemyTurn();
  await sleep(1050);
  await playEvents(startPhase(battle, 'enemy'));
  for (const unit of living(battle, 'enemy')) {
    if (battle.over) break;
    if (!unit.alive || unit.acted) continue;
    const plan = planUnit(battle, unit);
    state.focusUnit = unit;
    state.cursor = { x: unit.x, y: unit.y };
    await animateMove(unit, plan.dest.path);
    if (plan.action.type === 'attack' && plan.action.target.alive) {
      say(unit.name + ' attacks ' + plan.action.target.name + '!');
      await playEvents(resolveAttack(battle, unit, plan.action.target));
    } else if (plan.action.type === 'mend' && plan.action.target.alive) {
      await playEvents(resolveMend(battle, unit, plan.action.target));
    } else {
      await sleep(160);
    }
    unit.acted = true;
    if (checkEnd(battle)) break;
  }
  state.busy = false;
  if (battle.over) return endMission();
  battle.turn++;
  banner('TURN ' + battle.turn + ' — YOUR MOVE');
  sfx.turn();
  await playEvents(startPhase(battle, 'player'));
  state.focusUnit = null;
  state.hint = 'Turn ' + battle.turn + ' — ' + battle.mission.objective + '.';
  if (state.showThreat) refreshThreat();
  if (checkEnd(battle)) endMission();
}

async function endTurn() {
  if (state.busy || state.battle.phase !== 'player' || state.battle.over) return;
  say('You end the turn.');
  await enemyPhase();
}

// ---------- input ----------
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: (event.clientX - rect.left) * W / rect.width,
           y: (event.clientY - rect.top) * H / rect.height };
}
function tileAt(pos) {
  const x = Math.floor((pos.x - OX) / TILE), y = Math.floor((pos.y - OY) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

async function pressButton(id) {
  sfx.click();
  if (id.startsWith('mission')) { state.missionIndex = Number(id.slice(7)); return; }
  if (id === 'difficulty') {
    state.difficulty = state.difficulty === 'hard' ? 'normal' : 'hard'; return;
  }
  if (id === 'start') return startMission(state.missionIndex);
  if (id === 'begin') { state.screen = 'battle'; banner('TURN 1 — YOUR MOVE'); sfx.turn(); return; }
  if (id === 'resume') { state.screen = 'battle'; return; }
  if (id === 'restart') return startMission(state.missionIndex);
  if (id === 'next') return startMission(state.missionIndex + 1);
  if (id === 'quit' || id === 'quit2') { state.screen = 'title'; state.battle = null; return; }
  if (id === 'mute') return toggleMute();
  if (id === 'menu') { state.screen = 'pause'; return; }
  if (id === 'endturn') return endTurn();
  if (id === 'threat') {
    state.showThreat = !state.showThreat;
    if (state.showThreat) refreshThreat();
    return;
  }
  if (id === 'confirm') return confirmAttack();
  if (id === 'back') {
    if (state.forecast) { state.forecast = null; state.mode = 'target';
      state.targets = targetsFrom(state.battle, state.selected); }
    else if (state.mode === 'target' || state.mode === 'mend') {
      state.mode = 'action';
      state.targets = targetsFrom(state.battle, state.selected);
    }
    sfx.cancel(); return;
  }
  if (id === 'attack') {
    const unit = state.selected;
    if (unit.ability === 'mend' && state.mendTargets.length) {
      state.mode = 'mend'; state.targets = state.mendTargets;
      state.hint = 'Choose an ally to mend (+12 HP).';
    } else {
      state.mode = 'target';
      state.hint = 'Choose a target — you will see the forecast before striking.';
    }
    return;
  }
  if (id === 'wait') {
    const unit = state.selected;
    say(unit.name + ' waits on the ' + terrainAt(state.battle, unit.x, unit.y).name + '.');
    return finishUnitAction(unit);
  }
  if (id === 'undo') return undoMove();
}

function toggleMute() {
  state.muted = !state.muted;
  setMuted(state.muted);
}

async function clickTile(tile) {
  const battle = state.battle;
  if (!battle || state.busy || battle.phase !== 'player' || battle.over) return;
  state.cursor = tile;
  const occupant = unitAt(battle, tile.x, tile.y);

  if (state.forecast) return; // must Strike or go Back
  if (state.mode === 'mend') {
    const ally = state.targets.find((u) => u.x === tile.x && u.y === tile.y);
    if (ally) return confirmMend(ally);
    sfx.cancel(); state.mode = 'action';
    state.targets = targetsFrom(battle, state.selected);
    return;
  }
  if (state.mode === 'target') {
    const foe = state.targets.find((u) => u.x === tile.x && u.y === tile.y);
    if (foe) {
      state.forecast = forecast(battle, state.selected, foe);
      state.focusUnit = foe;
      sfx.select();
      return;
    }
    sfx.cancel(); state.mode = 'action';
    return;
  }
  if (state.mode === 'move' && state.selected) {
    const foe = state.targets.find((u) => u.x === tile.x && u.y === tile.y);
    if (foe) { // strike without moving
      state.mode = 'action'; state.reach = null; state.preMove = null;
      state.forecast = forecast(battle, state.selected, foe);
      state.focusUnit = foe;
      return;
    }
    const node = state.reach && state.reach.get(key(tile.x, tile.y));
    if (node && (node.x !== state.selected.x || node.y !== state.selected.y))
      return moveSelectedTo(node);
    if (occupant && occupant.side === 'player' && !occupant.acted &&
        occupant.id !== state.selected.id) return selectUnit(occupant);
    if (occupant) { state.focusUnit = occupant; return; }
    clearSelection(); sfx.cancel();
    return;
  }
  if (state.mode === 'action') {
    const foe = state.targets.find((u) => u.x === tile.x && u.y === tile.y);
    if (foe) {
      state.forecast = forecast(battle, state.selected, foe);
      state.focusUnit = foe;
      return;
    }
    return;
  }
  // idle
  if (occupant) {
    state.focusUnit = occupant;
    if (occupant.side === 'player' && !occupant.acted) selectUnit(occupant);
    else sfx.select();
  } else {
    state.focusUnit = null;
  }
}

canvas.addEventListener('pointermove', (event) => {
  state.mouse = canvasPos(event);
  const tile = tileAt(state.mouse);
  if (tile && state.screen === 'battle') {
    state.cursor = tile;
    const occupant = state.battle && unitAt(state.battle, tile.x, tile.y);
    if (occupant && !state.forecast) state.focusUnit = occupant;
    else if (state.selected) state.focusUnit = state.selected;
    if (state.mode === 'move' && state.reach) {
      const node = state.reach.get(key(tile.x, tile.y));
      state.pathPreview = node ? node.path : null;
    }
  }
});
canvas.addEventListener('pointerdown', async (event) => {
  state.mouse = canvasPos(event);
  const btn = [...state.buttons].reverse().find((b) =>
    state.mouse.x >= b.x && state.mouse.x <= b.x + b.w &&
    state.mouse.y >= b.y && state.mouse.y <= b.y + b.h);
  if (btn) return pressButton(btn.id);
  if (state.screen === 'battle') {
    const tile = tileAt(state.mouse);
    if (tile) return clickTile(tile);
  }
});
canvas.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  if (state.mode === 'action') undoMove();
  else if (state.selected) { clearSelection(); sfx.cancel(); }
});

addEventListener('keydown', async (event) => {
  const k = event.key.toLowerCase();
  if (k === 'm') return toggleMute();
  if (state.screen === 'title') {
    if (k === 'enter' || k === ' ') return startMission(state.missionIndex);
    if (['1', '2', '3'].includes(k)) state.missionIndex = Number(k) - 1;
    if (k === 'd') state.difficulty = state.difficulty === 'hard' ? 'normal' : 'hard';
    return;
  }
  if (state.screen === 'intro') {
    if (k === 'enter' || k === ' ') return pressButton('begin');
    return;
  }
  if (state.screen === 'pause') {
    if (k === 'escape' || k === 'p') state.screen = 'battle';
    return;
  }
  if (state.screen === 'end') {
    if (k === 'enter') return pressButton(
      state.battle.over === 'victory' && state.missionIndex < 2 ? 'next' : 'restart');
    if (k === 'escape') return pressButton('quit');
    return;
  }
  // battle
  const moves = { arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
                  arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1] };
  if (moves[k]) {
    event.preventDefault();
    state.cursor.x = Math.max(0, Math.min(COLS - 1, state.cursor.x + moves[k][0]));
    state.cursor.y = Math.max(0, Math.min(ROWS - 1, state.cursor.y + moves[k][1]));
    const occupant = unitAt(state.battle, state.cursor.x, state.cursor.y);
    if (occupant && !state.forecast) state.focusUnit = occupant;
    if (state.mode === 'move' && state.reach) {
      const node = state.reach.get(key(state.cursor.x, state.cursor.y));
      state.pathPreview = node ? node.path : null;
    }
    return;
  }
  if (k === 'enter' || k === ' ') { event.preventDefault(); return clickTile({ ...state.cursor }); }
  if (k === 'e') return endTurn();
  if (k === 't') return pressButton('threat');
  if (k === 'p') { state.screen = 'pause'; return; }
  if (k === 'escape') {
    if (state.forecast) return pressButton('back');
    if (state.mode === 'target' || state.mode === 'mend') return pressButton('back');
    if (state.mode === 'action') return undoMove();
    if (state.selected) { clearSelection(); sfx.cancel(); return; }
    state.screen = 'pause';
  }
});

// ---------- render loop ----------
function frame(time) {
  state.floaters = state.floaters.filter((f) => time - f.t0 < 1150);
  state.particles = state.particles.filter((p) => time - p.t0 < p.dur);
  render(ctx, state, time);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- screenshot scenes (?shot=...) ----------
// Real game states, staged deterministically: same code a player sees.
function stageShot(name) {
  if (name === 'title') { state.screen = 'title'; state.missionIndex = 0; return; }
  if (name === 'battle') {
    startMission(0, { intro: false });
    const b = state.battle;
    const place = (unitName, x, y, hp) => {
      const u = b.units.find((v) => v.name === unitName);
      u.x = x; u.y = y; if (hp) u.hp = hp; return u;
    };
    place('Bram', 4, 4); place('Sella', 4, 3, 19); place('Wren', 3, 5);
    place('Odile', 3, 6); place('Miren', 2, 4); place('Tomas', 4, 6, 22);
    place('Ghor', 7, 4, 26); place('Vess', 7, 3); place('Malk', 9, 5);
    place('Rudd', 7, 6, 17); place('Ilsa', 10, 2);
    b.turn = 3;
    say('Sella takes 7 damage (19 HP left).');
    say('Odile attacks Ghor!');
    say('Ghor takes 8 damage (26 HP left).');
    say('Turn 3 — the bridge is contested.');
    selectUnit(b.units.find((u) => u.name === 'Tomas'));
    state.cursor = { x: 7, y: 6 };
    const node = state.reach.get(key(5, 4));
    if (node) state.pathPreview = node.path;
    state.hint = 'Tomas the Cavalier — blue: move, red rings: targets. Charge +3 after 4 tiles!';
    return;
  }
  if (name === 'forecast') {
    startMission(2, { intro: false });
    const b = state.battle;
    const place = (unitName, x, y, hp) => {
      const u = b.units.find((v) => v.name === unitName);
      u.x = x; u.y = y; if (hp) u.hp = hp; return u;
    };
    place('Bram', 6, 4, 24); place('Sella', 6, 3); place('Wren', 5, 4);
    place('Odile', 6, 6); place('Miren', 4, 4); place('Tomas', 5, 7, 20);
    place('Vess', 7, 4, 15);
    b.turn = 5;
    say('The keep gate is breached!');
    say('Bram holds the road against the guard.');
    const odile = b.units.find((u) => u.name === 'Odile');
    const hask = b.units.find((u) => u.name === 'Hask');
    selectUnit(odile);
    state.mode = 'target'; state.reach = null;
    state.targets = targetsFrom(b, odile);
    state.forecast = forecast(b, odile, hask);
    state.focusUnit = hask;
    state.hint = 'Odile\'s ember will splash onto the guard beside Hask.';
    return;
  }
  if (name === 'victory') {
    startMission(0, { intro: false });
    const b = state.battle;
    for (const foe of living(b, 'enemy')) { foe.alive = false; foe.hp = 0; }
    b.kills = 5; b.turn = 6; b.over = 'victory';
    b.units.find((u) => u.name === 'Sella').hp = 14;
    state.screen = 'end';
    return;
  }
}

// ---------- scripted autotest (?autotest=1) ----------
// Plays a full mission through the real input handlers (player side driven
// by the same planner the enemy uses) and reports into the status line.
async function autotest() {
  const errors = [];
  addEventListener('error', (e) => errors.push(String(e.message)));
  try {
    startMission(0, { intro: false });
    let rounds = 0;
    while (!state.battle.over && rounds < 16) {
      rounds++;
      for (const unit of living(state.battle, 'player')) {
        if (state.battle.over || !unit.alive || unit.acted) continue;
        const plan = planUnit(state.battle, unit);
        await clickTile({ x: unit.x, y: unit.y });
        if (plan.dest.x !== unit.x || plan.dest.y !== unit.y)
          await clickTile({ x: plan.dest.x, y: plan.dest.y });
        if (plan.action.type === 'attack' && plan.action.target.alive) {
          await clickTile({ x: plan.action.target.x, y: plan.action.target.y });
          if (state.forecast) await pressButton('confirm');
          else await pressButton('wait');
        } else if (plan.action.type === 'mend' && plan.action.target.alive) {
          await pressButton('attack');
          await clickTile({ x: plan.action.target.x, y: plan.action.target.y });
          if (!unit.acted) await pressButton('wait');
        } else if (!unit.acted) {
          await pressButton(state.mode === 'action' ? 'wait' : 'endturn');
          if (!unit.acted && state.battle.phase === 'player') unit.acted = true;
        }
        while (state.busy) await sleep(60);
      }
      if (!state.battle.over) await endTurn();
      while (state.busy) await sleep(60);
    }
    const b = state.battle;
    const result = 'AUTOTEST ' + (b.over || 'unfinished') + ' turns=' + b.turn +
      ' kills=' + b.kills + ' losses=' + b.losses +
      ' players=' + living(b, 'player').length +
      ' enemies=' + living(b, 'enemy').length +
      ' errors=' + errors.length + (errors.length ? ' ' + errors.join(';') : '');
    statusEl.textContent = result;
    document.title = result;
  } catch (err) {
    statusEl.textContent = 'AUTOTEST FAILED ' + err.message;
    document.title = statusEl.textContent;
  }
}

if (params.get('shot')) stageShot(params.get('shot'));
if (params.get('autotest')) autotest();
window.__ember = { state, startMission, clickTile, pressButton, endTurn };
