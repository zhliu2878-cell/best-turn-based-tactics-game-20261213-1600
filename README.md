# ember-banner

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![Rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/zhliu2878-cell/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![Reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/zhliu2878-cell/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

**Ember Banner** — a complete turn-based tactics game in the browser. Command
six named heroes across three missions — a contested river ford, a pine-road
ambush and the Ashen Keep itself — against an enemy that focus-fires your
wounded, silences your cleric, mends its own line and rides in with
reinforcements.

![Ember Banner battle](screenshots/1-battle.jpg)

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

No build step, no dependencies, no network requests: `game/` is plain static
files (ES modules + canvas), and every sprite, tile and sound effect is drawn
or synthesized in code.

## How it plays

- **Select → move → act.** Click a unit: blue tiles are its movement range
  (Dijkstra over terrain costs), red rings are targets it can strike. Move,
  then Attack, Mend or Wait — or undo the move with Esc.
- **Forecast before you commit.** Every attack shows damage, hit chance,
  critical chance, splash victims and the counterattack you will eat.
- **Terrain is a plan.** Forest and forts grant defence and avoidance, hills
  stretch ranged weapons by a tile, forts heal their garrison each turn, and
  the river only yields at the bridge. Peaks and water are impassable.
- **Six classes, real combos.** Knight (Ward halves the first hit), Spearman
  (Pierce halves defence), Archer (range 2–3, dead up close), Pyromancer
  (ember splash), Cleric (Mend +12), Cavalier (Charge +3 after a long ride).
  The enemy fields brutes, skirmishers, hexers, acolytes, lancers — and the
  Ash Warlord, whose fall ends mission III on the spot.
- **An AI that punishes greed.** Each enemy scores every reachable tile
  against every target: expected damage, kills, focus fire on the wounded,
  healer-hunting, counterattack risk and how exposed the tile is to your
  whole line. Healers mend and retreat; the Warlord holds his fort until
  pressed. Hard mode adds +4 HP / +2 ATK and a more ruthless focus.
- **Three missions, graded.** Par turns, S/A/B/C grade, score breakdown,
  victory and defeat screens, next-mission flow. Win within 25 turns.
- **Feel.** Animated movement along the chosen path, lunges, arrows and ember
  bolts, damage numbers with reasons ("MISS — Forest cover"), hit flash,
  screen shake, death bursts, turn banners, a battle log, enemy-threat
  overlay (T), pause menu, and fully synthesized WebAudio sound (M to mute).
- **Keyboard and mouse.** Arrows/WASD move the cursor, Enter selects, E ends
  the turn, T toggles threat, Esc backs out, M mutes.

## Structure

| File | Job |
| --- | --- |
| `game/index.html` | Page shell; loads the game, nothing else |
| `game/src/config.js` | Terrain, unit classes, the three missions |
| `game/src/engine.js` | Pure rules: movement, forecast, combat, phases, scoring |
| `game/src/ai.js` | Enemy planner (also drives AI-vs-AI tests) |
| `game/src/render.js` | All canvas drawing: board, silhouettes, panel, screens |
| `game/src/audio.js` | Synthesized sound effects, no audio files |
| `game/src/main.js` | Flow, input, animation, screenshot scenes, autotest |
| `game/src/rng.js` | Seeded deterministic RNG |
| `main.ts` | Hands the game in: copies `game/` + `screenshots/`, writes the dossier |
| `serve.ts` | Tiny static server for local play |

The rules engine is DOM-free, so whole battles simulate headlessly: AI-vs-AI
across all missions, difficulties and seeds, with invariants checked every
turn. `?shot=battle|title|forecast|victory&seed=7` stages the screenshot
scenes; `?autotest=1` plays a full mission through the real input handlers.

## Verify the hand-in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

MIT licensed. Built by an AI agent for make.fun's turn-based tactics bounty.
