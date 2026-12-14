// Ember Banner — static game data: terrain, unit classes and the three missions.
// Everything the rules need to know about the world lives here; engine.js reads it.

export const COLS = 12;
export const ROWS = 9;

// cost: movement points to enter (Infinity = impassable). def/avoid: bonuses for
// a unit standing there. heal: HP restored at the start of its side's turn.
// rangeBonus: extra max attack range for ranged weapons fired from here.
export const TERRAIN = {
  '.': { name: 'Plain',   cost: 1,        def: 0, avoid: 0,  heal: 0, rangeBonus: 0 },
  'R': { name: 'Road',    cost: 1,        def: 0, avoid: 0,  heal: 0, rangeBonus: 0 },
  '=': { name: 'Bridge',  cost: 1,        def: 0, avoid: 0,  heal: 0, rangeBonus: 0 },
  'T': { name: 'Forest',  cost: 2,        def: 2, avoid: 15, heal: 0, rangeBonus: 0 },
  '^': { name: 'Hill',    cost: 2,        def: 1, avoid: 10, heal: 0, rangeBonus: 1 },
  '#': { name: 'Fort',    cost: 2,        def: 3, avoid: 10, heal: 4, rangeBonus: 0 },
  '~': { name: 'River',   cost: Infinity, def: 0, avoid: 0,  heal: 0, rangeBonus: 0 },
  'M': { name: 'Peak',    cost: Infinity, def: 0, avoid: 0,  heal: 0, rangeBonus: 0 },
};

// rng: [min, max] attack range in tiles (Manhattan). ability: the class trick
// the engine applies — pierce halves defence, splash burns neighbours of the
// target, charge rewards a long ride, mend is the cleric's heal action,
// ward shrugs off the first hit each turn, volley strikes twice at half power.
export const CLASSES = {
  knight:   { title: 'Knight',   hp: 30, atk: 11, def: 6, mov: 5, rng: [1, 1], skl: 8,  crit: 8,
              weapon: 'sword', ability: 'ward',   hue: '#e8b34b',
              blurb: 'Armoured anchor. Ward: first hit each turn deals half.' },
  spearman: { title: 'Spearman', hp: 26, atk: 10, def: 4, mov: 5, rng: [1, 1], skl: 9,  crit: 10,
              weapon: 'spear', ability: 'pierce', hue: '#7fc46a',
              blurb: 'Pierce: ignores half the target defence and terrain.' },
  archer:   { title: 'Archer',   hp: 21, atk: 10, def: 3, mov: 5, rng: [2, 3], skl: 12, crit: 15,
              weapon: 'bow',   ability: 'volley', hue: '#5fb8a6',
              blurb: 'Range 2-3, +1 from a hill. Cannot counter up close.' },
  mage:     { title: 'Pyromancer', hp: 20, atk: 12, def: 2, mov: 5, rng: [1, 2], skl: 10, crit: 12,
              weapon: 'ember', ability: 'splash', hue: '#e06c4f',
              blurb: 'Ember splash: foes beside the target burn for half.' },
  cleric:   { title: 'Cleric',   hp: 22, atk: 6,  def: 3, mov: 5, rng: [1, 2], skl: 9,  crit: 5,
              weapon: 'light', ability: 'mend',   hue: '#f2e3b3',
              blurb: 'Mend: heal an ally for 12 at range 1-2 instead of attacking.' },
  cavalier: { title: 'Cavalier', hp: 27, atk: 11, def: 4, mov: 7, rng: [1, 1], skl: 9,  crit: 10,
              weapon: 'lance', ability: 'charge', hue: '#6a9fd8',
              blurb: 'Charge: +3 attack after riding 4 or more tiles.' },
  brute:    { title: 'Brute',    hp: 34, atk: 12, def: 4, mov: 4, rng: [1, 1], skl: 6,  crit: 8,
              weapon: 'axe',   ability: 'none',   hue: '#b0574f',
              blurb: 'Slow, huge, hits like a falling gate.' },
  skirmisher:{ title: 'Skirmisher', hp: 23, atk: 10, def: 3, mov: 6, rng: [1, 1], skl: 11, crit: 14,
              weapon: 'dagger', ability: 'pierce', hue: '#9a6fc0',
              blurb: 'Fast knife work; pierces half your defence.' },
  hexer:    { title: 'Hexer',    hp: 20, atk: 11, def: 2, mov: 5, rng: [1, 2], skl: 10, crit: 10,
              weapon: 'hex',   ability: 'splash', hue: '#7a5fb0',
              blurb: 'Curses that splash onto anyone standing close.' },
  acolyte:  { title: 'Acolyte',  hp: 21, atk: 6,  def: 3, mov: 5, rng: [1, 2], skl: 9,  crit: 5,
              weapon: 'light', ability: 'mend',   hue: '#c9a86a',
              blurb: 'Mends the enemy line; keep pressure on.' },
  lancer:   { title: 'Lancer',   hp: 27, atk: 11, def: 4, mov: 7, rng: [1, 1], skl: 9,  crit: 10,
              weapon: 'lance', ability: 'charge', hue: '#8a5a44',
              blurb: 'Enemy cavalry. Do not let it build a charge.' },
  warlord:  { title: 'Ash Warlord', hp: 40, atk: 13, def: 6, mov: 5, rng: [1, 2], skl: 11, crit: 12,
              weapon: 'ember', ability: 'ward',   hue: '#d8433c',
              blurb: 'Boss of the Ashen Keep. Defeat him to end the war.' },
};

const u = (cls, name, x, y) => ({ cls, name, x, y });

// Maps are 12x9 rows of terrain glyphs (see TERRAIN). Player deploys west,
// the enemy holds the east. par: turn count a clean win should beat.
export const MISSIONS = [
  {
    id: 'ford', name: 'I · The Ember Ford', par: 7, objective: 'Rout the raiders',
    intro: 'Raiders hold the far bank of the Ember. Cross the bridge, use the ' +
           'trees for cover, and drive them from the ford.',
    map: [
      '....T~~..T..',
      '.T...~~.....',
      '....T~~..^..',
      '..^..==.....',
      '.R...==..T..',
      '....T~~.....',
      '.T...~~..^..',
      '....T~~.....',
      '..^..~~..T..',
    ],
    player: [
      u('knight', 'Bram', 1, 4), u('spearman', 'Sella', 1, 3),
      u('archer', 'Wren', 0, 4), u('mage', 'Odile', 1, 5),
      u('cleric', 'Miren', 0, 3), u('cavalier', 'Tomas', 0, 6),
    ],
    enemy: [
      u('brute', 'Ghor', 9, 4), u('skirmisher', 'Vess', 8, 3),
      u('hexer', 'Malk', 10, 5), u('spearman', 'Rudd', 8, 6),
      u('archer', 'Ilsa', 10, 2),
    ],
    reinforcements: [],
  },
  {
    id: 'pinewatch', name: 'II · Pinewatch Ambush', par: 9, objective: 'Rout the ambushers',
    intro: 'The pine road narrows to a killing ground. Forests blunt arrows ' +
           'and hide knives — advance under cover, mend as you go.',
    map: [
      '.TT...TT..T.',
      'T..T....T...',
      '..T..##..TT.',
      '.T...TT.....',
      'RRRRRRRRRRR#',
      '..T..TT..T..',
      '.TT...^..TT.',
      'T....TT.....',
      '..T....T..T.',
    ],
    player: [
      u('knight', 'Bram', 1, 4), u('spearman', 'Sella', 2, 3),
      u('archer', 'Wren', 0, 5), u('mage', 'Odile', 1, 6),
      u('cleric', 'Miren', 0, 3), u('cavalier', 'Tomas', 1, 2),
    ],
    enemy: [
      u('skirmisher', 'Vess', 8, 2), u('skirmisher', 'Pell', 8, 6),
      u('brute', 'Ghor', 9, 4), u('hexer', 'Malk', 10, 3),
      u('acolyte', 'Sune', 10, 5), u('archer', 'Ilsa', 11, 4),
      u('lancer', 'Corv', 9, 7),
    ],
    reinforcements: [],
  },
  {
    id: 'keep', name: 'III · The Ashen Keep', par: 11, objective: 'Defeat the Ash Warlord',
    intro: 'The Warlord waits on his fort while his guard holds the walls. ' +
           'Break the line before his riders arrive on turn 5.',
    map: [
      '....M...####',
      '.T..M..T#..#',
      '....M...#..#',
      '..^.....##.#',
      '.RRRRRRRR..#',
      '..^.....##.#',
      '....M...#..#',
      '.T..M..T#..#',
      '....M...####',
    ],
    player: [
      u('knight', 'Bram', 1, 4), u('spearman', 'Sella', 2, 3),
      u('archer', 'Wren', 0, 4), u('mage', 'Odile', 1, 6),
      u('cleric', 'Miren', 0, 3), u('cavalier', 'Tomas', 1, 2),
      u('archer', 'Juno', 0, 6),
    ],
    enemy: [
      u('warlord', 'Ash Warlord', 10, 4), u('brute', 'Ghor', 7, 3),
      u('brute', 'Hask', 7, 5),
      u('acolyte', 'Sune', 10, 6), u('archer', 'Ilsa', 9, 4),
      u('skirmisher', 'Vess', 8, 4),
    ],
    reinforcements: [
      { turn: 5, units: [u('lancer', 'Corv', 11, 0), u('lancer', 'Dain', 11, 8)] },
    ],
    boss: 'Ash Warlord',
  },
];

export const DIFFICULTIES = {
  normal: { name: 'Normal', enemyHp: 0, enemyAtk: 0, label: 'A fair fight' },
  hard:   { name: 'Hard',   enemyHp: 4, enemyAtk: 2, label: 'Enemies +4 HP, +2 ATK, ruthless AI' },
};
