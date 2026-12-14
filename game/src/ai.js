// Ember Banner — enemy AI (and the stand-in commander for AI-vs-AI tests).
// Each unit scores every tile it can reach against every target it could
// strike from there: expected damage and kills count for, counterattacks and
// standing in the open in front of the whole enemy line count against.

import { dist, forecast, living, mendTargetsFrom, reachableTiles,
         targetsFrom, terrainAt } from './engine.js';

function exposure(battle, unit, dest) {
  // Rough danger: how many foes could reach and hit this tile next turn.
  let danger = 0;
  for (const foe of living(battle, unit.side === 'player' ? 'enemy' : 'player')) {
    const reach = foe.mov + foe.rng[1];
    if (Math.abs(foe.x - dest.x) + Math.abs(foe.y - dest.y) <= reach) {
      danger += Math.max(1, foe.atk - unit.def);
    }
  }
  return danger;
}

function attackScore(battle, unit, dest, target, ruthless) {
  const ghost = { ...unit, x: dest.x, y: dest.y,
                  movedTiles: dest.path.length - 1 };
  const fc = forecast(battle, ghost, target, dest);
  const expected = fc.dmg * fc.hit / 100;
  let score = expected * 2;
  if (fc.kills) score += 26;                       // finish them
  score += (1 - target.hp / target.maxHp) * (ruthless ? 14 : 8); // focus fire
  if (target.ability === 'mend') score += 9;       // silence healers first
  if (battle.mission.boss === target.name) score += 6; // end the war
  for (const s of fc.splash) score += s.dmg * 0.9;
  if (fc.counter) score -= fc.counter.dmg * fc.counter.hit / 100 * 1.15;
  score += terrainAt(battle, dest.x, dest.y).def * 1.6;
  score -= exposure(battle, unit, dest) * (unit.hp < unit.maxHp * 0.4 ? 0.85 : 0.5);
  return score;
}

export function planUnit(battle, unit) {
  const ruthless = battle.difficulty === 'hard' || unit.side === 'player';
  const reach = reachableTiles(battle, unit);
  const foes = living(battle, unit.side === 'player' ? 'enemy' : 'player');
  let best = null;
  const consider = (plan) => { if (!best || plan.score > best.score) best = plan; };

  // Healers mend first: the most wounded reachable ally wins.
  if (unit.ability === 'mend') {
    for (const dest of reach.values()) {
      for (const ally of mendTargetsFrom(battle, unit, dest)) {
        const missing = ally.maxHp - ally.hp;
        consider({ unit, dest, action: { type: 'mend', target: ally },
                   score: 30 + missing * 2 - exposure(battle, unit, dest) * 0.4 });
      }
    }
    if (best) return best;
  }

  for (const dest of reach.values()) {
    for (const target of targetsFrom(battle, unit, dest)) {
      consider({ unit, dest, action: { type: 'attack', target },
                 score: attackScore(battle, unit, dest, target, ruthless) });
    }
  }
  if (best && best.score > 2) return best;

  // No good strike: advance. Melee closes in, ranged keeps its band, a hurt
  // healer falls back, and the Warlord holds his fort until pressed.
  const nearest = (dest) => Math.min(...foes.map((f) => dist(dest, f)));
  const holdsFort = unit.cls === 'warlord' && battle.turn < 6 &&
    foes.every((f) => dist(unit, f) > 5);
  for (const dest of reach.values()) {
    const d = nearest(dest);
    let score = terrainAt(battle, dest.x, dest.y).def * 2.2
      + terrainAt(battle, dest.x, dest.y).avoid * 0.06
      - exposure(battle, unit, dest) * 0.6;
    if (holdsFort) score -= dist(dest, unit) * 6;
    else if (unit.ability === 'mend') score += Math.min(d, 6) * 2.4;
    else if (unit.rng[1] > 1) score -= Math.abs(d - unit.rng[1]) * 3.2;
    else score -= d * 3.4;
    if (dest.x === unit.x && dest.y === unit.y) score += 0.5;
    consider({ unit, dest, action: { type: 'wait' }, score });
  }
  return best;
}

// Plans and immediately executes a whole side's turn (headless tests).
// The browser game instead calls planUnit one unit at a time so it can
// animate each move; both paths share the same scoring.
export function takeTurnHeadless(battle, side, engine) {
  const events = [];
  for (const unit of living(battle, side)) {
    if (battle.over) break;
    if (!unit.alive || unit.acted) continue;
    const plan = planUnit(battle, unit);
    unit.x = plan.dest.x; unit.y = plan.dest.y;
    unit.movedTiles = plan.dest.path.length - 1;
    if (plan.action.type === 'attack' && plan.action.target.alive) {
      events.push(...engine.resolveAttack(battle, unit, plan.action.target));
    } else if (plan.action.type === 'mend' && plan.action.target.alive) {
      events.push(...engine.resolveMend(battle, unit, plan.action.target));
    }
    unit.acted = true;
  }
  return events;
}
