// Ember Banner — pure battle rules. No DOM, no canvas: the same engine drives
// the browser game, the AI-vs-AI headless tests and the screenshot scenes.

import { CLASSES, COLS, DIFFICULTIES, MISSIONS, ROWS, TERRAIN } from './config.js';
import { hashSeed, makeRng } from './rng.js';

export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

let nextId = 1;
function spawn(spec, side, difficulty) {
  const c = CLASSES[spec.cls];
  const foe = side === 'enemy';
  const hp = c.hp + (foe ? DIFFICULTIES[difficulty].enemyHp : 0);
  return {
    id: nextId++, cls: spec.cls, name: spec.name, side,
    x: spec.x, y: spec.y, hp, maxHp: hp,
    atk: c.atk + (foe ? DIFFICULTIES[difficulty].enemyAtk : 0),
    def: c.def, mov: c.mov, skl: c.skl, crit: c.crit,
    rng: c.rng, weapon: c.weapon, ability: c.ability,
    acted: false, movedTiles: 0, wardUsed: false, alive: true,
  };
}

export function createBattle(missionIndex, difficulty = 'normal', seed = 1) {
  const mission = MISSIONS[missionIndex];
  const battle = {
    missionIndex, mission, difficulty, seed,
    terrain: mission.map.map((row) => [...row]),
    units: [
      ...mission.player.map((s) => spawn(s, 'player', difficulty)),
      ...mission.enemy.map((s) => spawn(s, 'enemy', difficulty)),
    ],
    turn: 1, phase: 'player', over: null, // over: 'victory' | 'defeat'
    rng: makeRng(hashSeed(mission.id, seed * 7919)),
    log: [], kills: 0, losses: 0, spawnedWaves: new Set(),
  };
  return battle;
}

export const terrainAt = (battle, x, y) => TERRAIN[battle.terrain[y][x]];
export const unitAt = (battle, x, y) =>
  battle.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const living = (battle, side) =>
  battle.units.filter((u) => u.alive && u.side === side);

// Dijkstra over terrain costs. Enemy-occupied tiles block passage; allied
// tiles may be crossed but not stopped on. Returns Map key -> {x,y,cost,path}.
export function reachableTiles(battle, unit) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const step = terrainAt(battle, x, y).cost;
      if (!Number.isFinite(step)) continue;
      const occupant = unitAt(battle, x, y);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > unit.mov) continue;
      const prev = best.get(key(x, y));
      if (!prev || cost < prev.cost) {
        const node = { x, y, cost, path: [...cur.path, { x, y }] };
        best.set(key(x, y), node);
        queue.push(node);
      }
    }
  }
  // Cannot end the move on an ally.
  for (const [k, node] of best) {
    const occupant = unitAt(battle, node.x, node.y);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

// Weapon reach from a tile: hills stretch ranged weapons by one.
export function weaponRange(battle, unit, from = unit) {
  const bonus = unit.rng[1] > 1 ? terrainAt(battle, from.x, from.y).rangeBonus : 0;
  return [unit.rng[0], unit.rng[1] + bonus];
}

export function targetsFrom(battle, unit, from = unit) {
  const [lo, hi] = weaponRange(battle, unit, from);
  return living(battle, unit.side === 'player' ? 'enemy' : 'player')
    .filter((foe) => { const d = dist(from, foe); return d >= lo && d <= hi; });
}

export function mendTargetsFrom(battle, unit, from = unit) {
  if (unit.ability !== 'mend') return [];
  return living(battle, unit.side)
    .filter((ally) => ally.id !== unit.id && ally.hp < ally.maxHp)
    .filter((ally) => { const d = dist(from, ally); return d >= 1 && d <= 2; });
}

// Every tile a unit could strike after moving — the red threat overlay.
export function threatTiles(battle, unit) {
  const tiles = new Set();
  for (const node of reachableTiles(battle, unit).values()) {
    const [lo, hi] = weaponRange(battle, unit, node);
    for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
      const d = Math.abs(x - node.x) + Math.abs(y - node.y);
      if (d >= lo && d <= hi) tiles.add(key(x, y));
    }
  }
  return tiles;
}

function strikeStats(battle, attacker, defender, from = attacker) {
  const ground = terrainAt(battle, defender.x, defender.y);
  let atk = attacker.atk;
  if (attacker.ability === 'charge' && attacker.movedTiles >= 4) atk += 3;
  let guard = defender.def + ground.def;
  if (attacker.ability === 'pierce') guard = Math.floor(guard / 2);
  const dmg = Math.max(1, atk - guard);
  const hit = Math.max(30, Math.min(98,
    82 + (attacker.skl - defender.skl) * 2 - ground.avoid));
  const crit = Math.max(0, attacker.crit + Math.floor((attacker.skl - defender.skl) / 2));
  return { dmg, hit, crit, guard, ground: ground.name };
}

// What the forecast panel shows before the player commits: both strikes,
// whether the defender can answer, and the splash victims, if any.
export function forecast(battle, attacker, defender, from = attacker) {
  const mine = strikeStats(battle, attacker, defender, from);
  const [lo, hi] = weaponRange(battle, defender);
  const d = dist(defender, from);
  const canCounter = defender.hp > mine.dmg && d >= lo && d <= hi;
  const counter = canCounter
    ? strikeStats(battle, defender, { ...attacker, x: from.x, y: from.y })
    : null;
  const splash = attacker.ability === 'splash'
    ? living(battle, defender.side)
        .filter((u) => u.id !== defender.id && dist(u, defender) === 1)
        .map((u) => ({ unit: u, dmg: Math.max(1, Math.floor(mine.dmg / 2)) }))
    : [];
  return { attacker, defender, ...mine, canCounter, counter, splash,
           kills: mine.dmg >= defender.hp };
}

function applyDamage(battle, target, amount, events, kind) {
  let dealt = amount;
  if (target.ability === 'ward' && !target.wardUsed && amount > 0) {
    dealt = Math.max(1, Math.floor(amount / 2));
    target.wardUsed = true;
    events.push({ type: 'ward', unit: target });
  }
  target.hp = Math.max(0, target.hp - dealt);
  events.push({ type: 'damage', unit: target, amount: dealt, kind });
  if (target.hp === 0 && target.alive) {
    target.alive = false;
    if (target.side === 'enemy') battle.kills++; else battle.losses++;
    events.push({ type: 'death', unit: target });
  }
  return dealt;
}

// Resolves one attack (plus splash and counterattack) and returns the event
// list the renderer animates: strike / miss / damage / death / counter...
export function resolveAttack(battle, attacker, defender) {
  const events = [];
  const fc = forecast(battle, attacker, defender);
  const roll = (stats, from, to, kind) => {
    events.push({ type: 'strike', from, to, kind, weapon: from.weapon });
    if (!battle.rng.chance(stats.hit)) {
      events.push({ type: 'miss', unit: to, why: terrainAt(battle, to.x, to.y).avoid > 0
        ? terrainAt(battle, to.x, to.y).name + ' cover' : 'dodged' });
      return false;
    }
    const crit = battle.rng.chance(stats.crit);
    const dmg = crit ? Math.floor(stats.dmg * 1.5) : stats.dmg;
    if (crit) events.push({ type: 'crit', unit: to });
    applyDamage(battle, to, dmg, events, kind);
    return true;
  };
  const landed = roll(fc, attacker, defender, 'attack');
  if (landed && defender.alive || landed) {
    for (const s of fc.splash) {
      if (s.unit.alive) applyDamage(battle, s.unit, s.dmg, events, 'splash');
    }
  }
  if (defender.alive && fc.counter) {
    events.push({ type: 'counter', unit: defender });
    roll(fc.counter, defender, attacker, 'counter');
  }
  checkEnd(battle);
  return events;
}

export function resolveMend(battle, healer, ally) {
  const amount = Math.min(12, ally.maxHp - ally.hp);
  ally.hp += amount;
  return [{ type: 'mend', from: healer, unit: ally, amount }];
}

// Forts mend their garrison; wards refresh; reinforcements ride in.
export function startPhase(battle, side) {
  battle.phase = side;
  const events = [];
  for (const unit of living(battle, side)) {
    unit.acted = false;
    unit.movedTiles = 0;
    unit.wardUsed = false;
    const heal = terrainAt(battle, unit.x, unit.y).heal;
    if (heal > 0 && unit.hp < unit.maxHp) {
      const amount = Math.min(heal, unit.maxHp - unit.hp);
      unit.hp += amount;
      events.push({ type: 'mend', from: unit, unit, amount, fort: true });
    }
  }
  if (side === 'enemy') {
    for (const wave of battle.mission.reinforcements) {
      if (wave.turn === battle.turn && !battle.spawnedWaves.has(wave.turn)) {
        battle.spawnedWaves.add(wave.turn);
        for (const spec of wave.units) {
          if (!unitAt(battle, spec.x, spec.y)) {
            const unit = spawn(spec, 'enemy', battle.difficulty);
            battle.units.push(unit);
            events.push({ type: 'arrive', unit });
          }
        }
      }
    }
  }
  return events;
}

export function checkEnd(battle) {
  if (battle.over) return battle.over;
  const players = living(battle, 'player').length;
  const enemies = living(battle, 'enemy').length;
  const bossDown = battle.mission.boss &&
    !battle.units.some((u) => u.alive && u.name === battle.mission.boss);
  if (players === 0 || battle.turn > 25) battle.over = 'defeat'; // dusk falls: objective failed
  else if (enemies === 0 || bossDown) battle.over = 'victory';
  return battle.over;
}

// End-of-mission grade: speed against par, minus fallen allies.
export function missionScore(battle) {
  const speed = Math.max(0, (battle.mission.par + 3 - battle.turn)) * 120;
  const survival = living(battle, 'player').length * 150;
  const rout = battle.kills * 60;
  const total = speed + survival + rout;
  const grade = battle.over !== 'victory' ? '—'
    : battle.losses === 0 && battle.turn <= battle.mission.par ? 'S'
    : total >= 1500 ? 'A' : total >= 1100 ? 'B' : 'C';
  return { total, grade, speed, survival, rout };
}
