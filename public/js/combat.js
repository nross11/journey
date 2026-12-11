// Side game rules: player combat stats, skills, enemies, runs, the boss and loot.
// Pure logic, no drawing. Every number here is a GUESS to tune during the prototype.

import { STATS, STAT_HABIT } from './rules.js';

export const SLOTS = ['head', 'body', 'hands', 'feet', 'weapon'];
export const SLOT_NAME = { head: 'Head', body: 'Body', hands: 'Hands', feet: 'Feet', weapon: 'Weapon' };
// Gear models (drawn in voxel.js) and the stat each one helps.
export const MODELS = {
  head: [['helm', 'Helm', 'STR'], ['hood', 'Hood', 'AGI'], ['circlet', 'Circlet', 'SPI']],
  body: [['jerkin', 'Jerkin', 'AGI'], ['cuirass', 'Cuirass', 'STR'], ['robe', 'Robe', 'INT']],
  hands: [['wraps', 'Wraps', 'AGI'], ['gauntlets', 'Gauntlets', 'STR'], ['bracers', 'Bracers', 'SPI']],
  feet: [['boots', 'Boots', 'AGI'], ['sabatons', 'Sabatons', 'STA']],
  weapon: [['sword', 'Sword', 'STR'], ['axe', 'Axe', 'STA'], ['staff', 'Staff', 'INT']],
};

export const SKILLS = {
  STR: { id: 'heavy', name: 'Heavy Strike', cost: 2, desc: 'A big two-handed hit.' },
  AGI: { id: 'quick', name: 'Quick Step', cost: 1, desc: 'Dodge every attack this round and strike lightly.' },
  INT: { id: 'firebolt', name: 'Firebolt', cost: 2, desc: 'Magic damage that grows with Intellect.' },
  SPI: { id: 'mend', name: 'Mend', cost: 2, desc: 'Heal yourself. Twice per fight.' },
  STA: { id: 'second', name: 'Second Wind', cost: 0, desc: 'Big heal and +2 energy. Once per run.' },
};
export const SKILLS2 = {
  STR: { name: 'Cleave', desc: 'Hits every enemy at once.' },
  AGI: { name: 'Riposte', desc: 'Counter the next attack against you.' },
  INT: { name: 'Frost Bind', desc: 'Freeze an enemy so it loses its next turn.' },
  SPI: { name: 'Ward', desc: 'A shield that soaks up the next hits.' },
  STA: { name: 'Iron Will', desc: 'Survive one killing blow with 1 health.' },
};
export const SKILL_UNLOCK = 3; // stat level of skill 1's rank 2 (rank 1 comes with the first logged day)
export const RANK_LEVELS = [3, 10, 22]; // ranks 2, 3, 4
export const skillRank = L => 1 + RANK_LEVELS.filter(x => L >= x).length; // once unlocked
const rankMult = r => 1 + 0.2 * (r - 1);
// A stat's first skill unlocks the first day you log that habit (Nick, 2026-12-02); later ranks come with levels.
export const statSkillRank = (stats, s) => !stats[s]?.tracked || !(stats[s].logged || (stats[s].level || 1) >= SKILL_UNLOCK) ? 0 : skillRank(stats[s].level || 1);

export const BOSS = { id: 'gristle', name: 'Gristle the Boar King' };
const ROMAN = ['', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'];
export const bossName = loop => BOSS.name + (ROMAN[loop] ?? ` ${loop + 1}`);

// The boss resets to full health every run. Its strength (scale `s`) is fixed when it is set:
// tuned so that you'd win about TUNE.winTarget of runs after one fully on-track week.
export const TUNE = {
  perLevel: 0.10, // every stat level is worth +10% of that stat's power, at any level
  winTarget: 0.85, // a careful player's win chance after one on-track week, against a freshly set boss
  bossHP: 240, bossAtk: 5, atkExp: 0.6, // boss HP grows with s, attack with s^atkExp (knob for builds that can't grow HP)
  trashHP: 15, trashAtk: 3,
  miniWinTarget: 0.93, miniHP: 120, miniAtk: 4, // the midweek mini boss: easier to win, no packs
  simRuns: 240,
};
// ---- rarity ----
// Four tiers. Each item also has a quality step q inside its tier; the bonus grows with both.
export const RARITY = ['common', 'uncommon', 'rare', 'epic']; // white, green, blue, purple
const TIER_BASE = [1, 4, 8, 13]; // bonus % at q = 0
const QMAX = [2, 2, 3, 4]; // highest quality step per tier
const TIER_REQ = [1, 2, 5, 10]; // stat level needed to wear
const ADJ = [['Worn', 'Plain', 'Sturdy'], ["Boar King's"], ["Tusklord's"], ['Ancient']];
// Loot is rolled against the current rarity of the slot it lands in (Nick, 2026-12-02).
export const LOOT = {
  tierUp: [0.55, 0.15, 0.04, 0], // chance a weekly boss drop is one tier better than what you wear there
  skip: [0.01, 0.01, 0, 0], // chance it jumps two tiers
  better: 0.50, // chance it's a slightly better piece of the same tier; otherwise an equal or lesser one
  miniFactor: 0.5, // a mini boss has half the tier-up (and skip) chance
};
export const itemPct = (tier, q) => TIER_BASE[tier] + q;
export function makeItem(slot, tier, q, rng = Math.random, model) {
  const list = MODELS[slot];
  const [m, noun, stat] = model ? list.find(x => x[0] === model) : list[Math.floor(rng() * list.length)];
  q = Math.max(0, Math.min(QMAX[tier], q));
  const adj = ADJ[tier][Math.min(q, ADJ[tier].length - 1)];
  return { id: 'i' + Date.now().toString(36) + Math.floor(rng() * 1e9).toString(36), slot, model: m, stat, tier, q, pct: itemPct(tier, q), req: TIER_REQ[tier], name: `${adj} ${noun}`, from: 'boss' };
}
const rank = it => it ? (it.tier || 0) * 10 + (it.q || 0) : -1;
export const isBetter = (a, b) => rank(a) > rank(b);

// Every hero starts in plain white kit, one piece per slot, so any boss drop is progress.
export const STARTER = [
  { id: 'start-head', slot: 'head', model: 'hood', stat: 'AGI', tier: 0, q: 0, pct: 1, req: 1, name: 'Patched Hood', from: 'starter' },
  { id: 'start-body', slot: 'body', model: 'jerkin', stat: 'STA', tier: 0, q: 0, pct: 1, req: 1, name: 'Worn Tunic', from: 'starter' },
  { id: 'start-hands', slot: 'hands', model: 'wraps', stat: 'AGI', tier: 0, q: 0, pct: 1, req: 1, name: 'Rag Wraps', from: 'starter' },
  { id: 'start-feet', slot: 'feet', model: 'boots', stat: 'AGI', tier: 0, q: 0, pct: 1, req: 1, name: 'Old Boots', from: 'starter' },
  { id: 'start-weapon', slot: 'weapon', model: 'sword', stat: 'STR', tier: 0, q: 0, pct: 1, req: 1, name: 'Rusty Sword', from: 'starter' },
];
export function newGame() {
  return addStarter({ v: 5, boss: { loop: 0, kills: 0, s: null, setDay: null }, mini: null, inventory: [], equipped: {}, runs: 0, wins: 0, tutorialDone: false, updatedAt: 0 });
}
// Adds any missing starter piece to the bag and wears it in an empty slot.
function addStarter(g) {
  g = { ...g, inventory: g.inventory.slice(), equipped: { ...g.equipped } };
  for (const it of STARTER) {
    if (!g.inventory.some(i => i.id === it.id)) g.inventory.unshift({ ...it });
    if (!g.equipped[it.slot]) g.equipped[it.slot] = it.id;
  }
  return g;
}
// Older saves kept boss damage between runs; that is gone now.
export function migrateGame(g) {
  if (!g) return newGame();
  // v3: level costs changed, so a boss set under the old numbers is re-set once.
  if (!g.v || g.v < 3) g = { ...g, v: 3, boss: { loop: g.boss?.loop || 0, kills: g.boss?.kills || 0, s: null, setDay: null } };
  // v4: starter gear. The boss is re-set so its strength is tuned with that gear on.
  if (g.v < 4) g = { ...addStarter(g), v: 4, boss: { ...g.boss, s: null, setDay: null } };
  // v5: rarity tiers and cheaper early levels. Old drops (+3-5%) become greens; starter kit is white. Bosses re-set.
  if (g.v < 5) {
    const inventory = g.inventory.map(it => {
      if (it.tier != null) return it;
      if (it.from === 'starter') return { ...it, tier: 0, q: 0, pct: 1, req: 1 };
      const q = Math.max(0, Math.min(QMAX[1], (it.pct || 4) - 4));
      return { ...it, tier: 1, q, pct: itemPct(1, q), req: TIER_REQ[1] };
    });
    g = { ...g, v: 5, inventory, boss: { ...g.boss, s: null, setDay: null }, mini: null };
  }
  return g;
}

export function gearBonus(game, stats) {
  const g = { STR: 0, AGI: 0, INT: 0, SPI: 0, STA: 0 };
  for (const slot of SLOTS) {
    const it = game.inventory.find(i => i.id === game.equipped[slot]);
    if (it && canEquip(it, stats)) g[it.stat] += it.pct / 100;
  }
  return g;
}
export const canEquip = (it, stats) => (stats[it.stat]?.level || 1) >= it.req;

// Power level of a stat: tracked stats count partial progress toward the next level.
export const powerLevel = x => !x ? 1 : !x.tracked ? 1 : x.level + (x.need ? x.frac : 0);
export function playerFrom(stats, game) {
  const L = s => stats[s]?.level || 1;
  const P = s => Math.pow(1 + TUNE.perLevel, powerLevel(stats[s]) - 1);
  const g = gearBonus(game, stats);
  const skills = [];
  for (const s of STATS) {
    if (!stats[s]?.tracked) continue;
    const rank = statSkillRank(stats, s);
    if (rank) skills.push({ ...SKILLS[s], stat: s, rank });
  }
  // Basic attacks grow with your strongest tracked stat, so every habit you track makes you hit harder.
  // Untracked stats sit at level 1: they never block a fight, they just don't add growth.
  // The fight never tests a stat you don't track. Basic attack: STR if tracked, else INT, else your character level.
  const tracked = STATS.filter(s => stats[s]?.tracked);
  const avg = tracked.length ? tracked.reduce((a, s) => a + powerLevel(stats[s]), 0) / tracked.length : 1;
  const atkPow = stats.STR?.tracked ? P('STR') : stats.INT?.tracked ? P('INT') : Math.pow(1 + TUNE.perLevel, avg - 1);
  const agi = !!stats.AGI?.tracked;
  const maxHP = Math.round(60 * P('STA') * (1 + g.STA));
  return {
    maxHP, hp: maxHP, maxEn: 5, en: 2,
    atk: 7 * atkPow * (1 + g.STR),
    agi, speed: agi ? L('AGI') : 0, // without AGI, turns simply alternate
    dodge: agi ? Math.min(0.35, 0.04 * P('AGI') * (1 + g.AGI)) : 0,
    fire: 10 * P('INT') * (1 + g.INT),
    heal: 12 * P('SPI') * (1 + g.SPI),
    // Spirit: a little health back every turn, and +1 energy every third turn.
    regen: stats.SPI?.tracked ? Math.max(1, Math.round(2 * P('SPI') * (1 + g.SPI))) : 0,
    skills, g,
  };
}

// ---- enemies ----
function boarling(sc, i, rng) {
  const hp = Math.round(TUNE.trashHP * sc * (0.9 + rng() * 0.2));
  return { kind: 'boarling', name: 'Bristleback', hp, maxHP: hp, atk: TUNE.trashAtk * Math.pow(sc, TUNE.atkExp), speed: 2, last: null, slot: i };
}
export function makeBoss(sc, loop) {
  const maxHP = Math.round(TUNE.bossHP * sc);
  return { kind: 'gristle', boss: true, name: bossName(loop), loop, hp: maxHP, maxHP, atk: TUNE.bossAtk * Math.pow(sc, TUNE.atkExp), speed: 3, last: null, buff: 0, slot: 0 };
}
// The midweek mini boss: less health, simple moves (hits and one telegraphed charge), no packs before it.
export const MINI = { name: 'Bristleback Brute' };
export function makeMini(sc) {
  const maxHP = Math.round(TUNE.miniHP * sc);
  return { kind: 'brute', boss: true, mini: true, name: MINI.name, hp: maxHP, maxHP, atk: TUNE.miniAtk * Math.pow(sc, TUNE.atkExp), speed: 2, last: null, slot: 0 };
}
// The tutorial is a small boss that always drops a green.
export const TUTORIAL_BOSS = { name: 'Runt of the Litter' };
function tutorialBoss() {
  return { kind: 'brute', boss: true, name: TUTORIAL_BOSS.name, hp: 30, maxHP: 30, atk: 2.5, speed: 1, last: null, slot: 0, tutorial: true };
}

const MOVES = {
  gore: { label: 'Gore', mult: 1.0 },
  paw: { label: 'Pawing the ground', mult: 0, prep: true, note: 'charge coming' },
  charge: { label: 'Charge', mult: 2.2, big: true },
  swipe: { label: 'Tusk Swipe', mult: 1.1 },
  stomp: { label: 'Paws the earth', mult: 0, prep: true, note: 'trample coming' },
  trample: { label: 'Trample', mult: 3.0, big: true },
  bellow: { label: 'Bellow', mult: 0, buff: true, note: 'hits harder' },
};

function pickMove(e, rng) {
  if (e.kind === 'brute') {
    if (e.last === 'paw') return 'charge';
    if (e.tutorial) return e.last === 'gore' ? 'paw' : 'gore';
    return rng() < 0.3 && e.last !== 'charge' ? 'paw' : rng() < 0.5 ? 'swipe' : 'gore';
  }
  if (e.kind === 'boarling') {
    if (e.last === 'paw') return 'charge';
    if (e.tutorial) return e.last === 'gore' ? 'paw' : 'gore';
    return rng() < 0.3 && e.last !== 'charge' ? 'paw' : 'gore';
  }
  if (e.last === 'stomp') return 'trample';
  const r = rng();
  if (e.buff < 2 && e.last !== 'bellow' && r < 0.15) return 'bellow';
  if (e.last !== 'trample' && r < 0.45) return 'stomp';
  return r < 0.75 ? 'swipe' : 'gore';
}

export function intentOf(e, player) {
  const m = MOVES[e.next];
  const dmg = Math.round(e.atk * m.mult * (1 + 0.2 * (e.buff || 0)));
  return { ...m, id: e.next, dmg };
}

// ---- runs ----
// ctx: { stats, game, rng, tutorial }. The boss must be set (game.boss.s) for a real run.
export function startRun(ctx) {
  const rng = ctx.rng || Math.random;
  const sc = ctx.game.boss.s || 1;
  const player = playerFrom(ctx.stats, ctx.game);
  const solo = ctx.tutorial || ctx.mini; // the tutorial and the mini boss are a single boss fight
  const nPacks = solo ? 0 : 1 + Math.floor(rng() * 3); // 1-3
  const packs = [];
  for (let p = 0; p < nPacks; p++) {
    const n = player.skills.length === 0 || rng() < 0.45 ? 1 : 2; // heroes with no skills yet face single boars
    packs.push(Array.from({ length: n }, (_, i) => boarling(sc, i, rng)));
  }
  const run = { sc, player, packs, packIndex: 0, phase: solo ? 'boss' : 'pack', enemies: null, round: 0, log: [], secondWindUsed: false, mendLeft: 2, loot: [], over: false, result: null, tutorial: !!ctx.tutorial, mini: !!ctx.mini, ctx };
  if (ctx.tutorial) enterFight(run, [tutorialBoss()]);
  else if (ctx.mini) enterFight(run, [makeMini(ctx.game.mini?.s || 1)]);
  else enterFight(run, packs[0]);
  return run;
}

function enterFight(run, enemies) {
  run.enemies = enemies;
  run.round = 0;
  run.player.en = Math.max(run.player.en, 2);
  run.mendLeft = 2;
  newRound(run);
}

function newRound(run) {
  run.round++;
  run.guard = false; run.evade = false;
  const rng = run.ctx.rng || Math.random;
  for (const e of run.enemies) if (e.hp > 0) e.next = pickMove(e, rng);
}

export const alive = run => run.enemies.filter(e => e.hp > 0);
export const playerFirst = run => run.player.agi ? run.player.speed >= Math.max(...alive(run).map(e => e.speed)) : run.round % 2 === 1;

export function availableActions(run) {
  const p = run.player;
  const acts = [{ id: 'attack', name: 'Attack', cost: 0, ok: true }];
  for (const s of p.skills) {
    let ok = p.en >= s.cost, why = ok ? '' : `Needs ${s.cost} energy`;
    if (s.id === 'mend' && run.mendLeft <= 0) { ok = false; why = 'Used twice this fight'; }
    if (s.id === 'second' && run.secondWindUsed) { ok = false; why = 'Used this run'; }
    acts.push({ ...s, ok, why });
  }
  acts.push({ id: 'guard', name: 'Guard', cost: 0, ok: true, desc: 'Take half damage this round, +2 energy.' });
  return acts;
}

const vary = (rng, n) => Math.max(1, Math.round(n * (0.88 + rng() * 0.24)));

// Resolve one round. Returns a list of events for the UI to animate.
export function act(run, actionId, targetIndex = 0) {
  if (run.over) return [];
  const rng = run.ctx.rng || Math.random;
  const p = run.player, ev = [];
  const targets = alive(run);
  let target = run.enemies[targetIndex];
  if (!target || target.hp <= 0) target = targets[0];

  const doPlayer = () => {
    if (p.hp <= 0) return;
    const sk = p.skills.find(s => s.id === actionId);
    const rm = sk ? rankMult(sk.rank) : 1;
    if (sk) p.en -= sk.cost;
    const hit = (n, kind) => {
      target.hp = Math.max(0, target.hp - n);
      ev.push({ t: 'hit', who: 'player', kind, target: target.slot, dmg: n, killed: target.hp <= 0 });
    };
    switch (actionId) {
      case 'attack': hit(vary(rng, p.atk), 'attack'); break;
      case 'heavy': hit(vary(rng, p.atk * 2.2 * rm), 'heavy'); break;
      case 'quick': run.evade = true; ev.push({ t: 'buff', kind: 'quick' }); hit(vary(rng, p.atk * 0.6 * rm), 'quick'); break;
      case 'firebolt': hit(vary(rng, p.fire * rm), 'fire'); break;
      case 'mend': { run.mendLeft--; const h = Math.min(p.maxHP - p.hp, Math.round(p.heal * rm)); p.hp += h; ev.push({ t: 'heal', amount: h }); break; }
      case 'second': { run.secondWindUsed = true; const h = Math.min(p.maxHP - p.hp, Math.round(p.maxHP * Math.min(1, 0.35 * rm))); p.hp += h; p.en = Math.min(p.maxEn, p.en + 2); ev.push({ t: 'heal', amount: h, en: 2 }); break; }
      case 'guard': run.guard = true; p.en = Math.min(p.maxEn, p.en + 2); ev.push({ t: 'guard' }); break;
    }
  };

  const doEnemies = () => {
    for (const e of alive(run)) {
      if (p.hp <= 0) break;
      const m = intentOf(e, p);
      e.last = e.next;
      if (m.buff) { e.buff = (e.buff || 0) + 1; ev.push({ t: 'enemyBuff', who: e.slot, label: m.label }); continue; }
      if (m.prep) { ev.push({ t: 'enemyPrep', who: e.slot, label: m.label }); continue; }
      let dmg = vary(rng, m.dmg);
      if (run.evade || rng() < p.dodge) { ev.push({ t: 'dodge', who: e.slot, label: m.label }); continue; }
      if (run.guard) dmg = Math.max(1, Math.round(dmg / 2));
      p.hp = Math.max(0, p.hp - dmg);
      ev.push({ t: 'enemyHit', who: e.slot, label: m.label, dmg, big: !!m.big, guarded: run.guard });
    }
  };

  if (playerFirst(run)) { doPlayer(); doEnemies(); } else { doEnemies(); doPlayer(); }

  // Outcomes
  const boss = run.enemies.find(e => e.boss);
  if (p.hp <= 0) {
    run.over = true; run.result = 'dead'; ev.push({ t: 'dead' });
  } else if (boss && boss.hp <= 0) {
    ev.push({ t: 'bossDown' }); finishBoss(run, true, ev);
  } else if (!alive(run).length) {
    ev.push({ t: 'packClear', pack: run.packIndex });
    run.phase = 'between';
  } else {
    if (p.regen) {
      const h = Math.min(p.maxHP - p.hp, p.regen);
      const en = run.round % 3 === 0 && p.en < p.maxEn ? 1 : 0;
      p.hp += h; p.en += en;
      if (h || en) ev.push({ t: 'regen', amount: h, en });
    }
    newRound(run);
  }
  return ev;
}

// After a cleared pack: go to the next pack or the boss.
export function advance(run) {
  if (run.phase !== 'between' || run.over) return null;
  run.packIndex++;
  if (run.packIndex < run.packs.length) { run.phase = 'pack'; enterFight(run, run.packs[run.packIndex]); return 'pack'; }
  run.phase = 'boss';
  enterFight(run, [makeBoss(run.sc, run.ctx.game.boss.loop)]);
  return 'boss';
}

function finishBoss(run, killed, ev) {
  run.over = true;
  run.result = 'bossKilled';
  const it = rollLoot(run); run.loot.push(it); ev.push({ t: 'loot', item: it }); // gear only ever drops from a boss kill
}

// Apply a finished run to the saved game state. Returns the new game object.
export function applyRun(game, run) {
  const g = JSON.parse(JSON.stringify(game));
  for (const it of run.loot) g.inventory.push(it);
  // A wearable upgrade goes straight on, so the drop shows on your hero right away.
  for (const it of run.loot) { const cur = g.inventory.find(i => i.id === g.equipped[it.slot]); if (!cur || (isBetter(it, cur) && canEquip(it, run.ctx.stats || {}))) g.equipped[it.slot] = it.id; }
  if (run.tutorial) { g.tutorialDone = true; return g; }
  g.runs++;
  if (run.mini) {
    if (run.result === 'bossKilled') { g.wins++; g.mini = { ...g.mini, beaten: true }; }
    return g;
  }
  if (run.result === 'bossKilled') {
    g.wins++;
    g.boss = { loop: g.boss.loop + 1, kills: (g.boss.kills || 0) + 1, s: null, setDay: null }; // the next one is set from your stats then
  }
  return g;
}

// ---- boss tuning by simulation ----
// A simple sensible player: guard or dodge big hits, heal when low, spend energy on the best damage skill.
function policy(run) {
  const p = run.player, foes = alive(run);
  const bigDmg = foes.reduce((a, e) => { const it = intentOf(e, p); return a + (it.big ? it.dmg : 0); }, 0);
  const big = bigDmg > 0 && (bigDmg >= p.hp * 0.2 || p.skills.length > 0); // shrug off hits that barely matter unless energy is useful
  const has = id => availableActions(run).find(a => a.id === id && a.ok);
  if (p.hp < p.maxHP * 0.35) { if (has('mend')) return 'mend'; if (has('second')) return 'second'; }
  const best = Math.max(p.atk, has('firebolt') ? p.fire : 0, has('heavy') ? p.atk * 2.2 : 0);
  if (big && !(foes.length === 1 && foes[0].hp <= best * 0.88)) return has('quick') ? 'quick' : 'guard'; // no need to guard if this hit wins it
  const dmgSkill = [['firebolt', p.fire], ['heavy', p.atk * 2.2]].filter(([id]) => has(id)).sort((a, b) => b[1] - a[1])[0];
  if (dmgSkill && dmgSkill[1] > p.atk * 1.4) return dmgSkill[0];
  return 'attack';
}
// A careless player: attacks or uses a damage skill every turn, never guards, heals or reacts to a telegraph.
function carelessPolicy(run) {
  const p = run.player;
  const has = id => availableActions(run).find(a => a.id === id && a.ok);
  const dmgSkill = [['firebolt', p.fire], ['heavy', p.atk * 2.2]].filter(([id]) => has(id)).sort((a, b) => b[1] - a[1])[0];
  return dmgSkill && dmgSkill[1] > p.atk ? dmgSkill[0] : 'attack';
}
function seeded(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }

// Share of full runs (packs + boss) a sensible player wins with these stats against boss scale sc.
export function winRate(stats, game, sc, runs = TUNE.simRuns, seed = 12345, mini = false, careless = false) {
  const pick = careless ? carelessPolicy : policy;
  const rng = seeded(seed);
  const g = mini ? { ...game, mini: { ...(game.mini || {}), s: sc } } : { ...game, boss: { ...game.boss, s: sc } };
  let wins = 0;
  for (let i = 0; i < runs; i++) {
    const run = startRun({ stats, game: g, rng, mini });
    let n = 0;
    while (!run.over && n++ < 400) {
      if (run.phase === 'between') { advance(run); continue; }
      const t = alive(run).sort((a, b) => a.hp - b.hp)[0];
      act(run, pick(run), run.enemies.indexOf(t));
    }
    if (run.result === 'bossKilled') wins++;
  }
  return wins / runs;
}

// Find the boss scale where these (projected) stats win about TUNE.winTarget of runs.
export function tuneBoss(projected, game, mini = false) {
  const target = mini ? TUNE.miniWinTarget : TUNE.winTarget;
  let lo = Math.log(0.05), hi = Math.log(400);
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    if (winRate(projected, game, Math.exp(mid), TUNE.simRuns, 12345, mini) > target) lo = mid; else hi = mid;
  }
  return Math.exp((lo + hi) / 2);
}
export const tuneMini = (projected, game) => tuneBoss(projected, game, true);

// ---- the weekly mini boss ----
// Set once per week (on the first visit, normally Monday) from your stats plus on-pace growth through Wednesday.
// Fightable Thursday to Sunday, as often as you like, until beaten; it expires when the week ends.
export const MINI_DAYS = [3, 4, 5, 6]; // days after Monday: Thu, Fri, Sat, Sun
export const miniOpen = (game, ws, dayIdx) => !!game.mini?.s && game.mini.week === ws && !game.mini.beaten && MINI_DAYS.includes(dayIdx);

// ---- loot ----
// One drop per boss kill. It lands in one of your weakest slots and is rolled against what you wear there.
export function rollDrop(game, kind, rng = Math.random) {
  const worn = slot => game.inventory.find(i => i.id === game.equipped?.[slot]);
  const low = Math.min(...SLOTS.map(s => worn(s)?.tier || 0));
  const slots = SLOTS.filter(s => (worn(s)?.tier || 0) === low);
  const slot = slots[Math.floor(rng() * slots.length)];
  const cur = worn(slot) || { tier: 0, q: 0 };
  const t = cur.tier || 0, q = cur.q || 0;
  if (kind === 'tutorial') return makeItem(slot, Math.max(1, t), 0, rng); // the tutorial always drops a green
  const f = kind === 'mini' ? LOOT.miniFactor : 1;
  const skip = LOOT.skip[t] * f, up = LOOT.tierUp[t] * f;
  const r = rng();
  if (r < skip) return makeItem(slot, Math.min(3, t + 2), 0, rng);
  if (r < skip + up) return makeItem(slot, t + 1, 0, rng);
  if (r < skip + up + LOOT.better && q < QMAX[t]) return makeItem(slot, t, q + 1, rng);
  return makeItem(slot, t, Math.floor(rng() * (q + 1)), rng); // an equal or lesser piece, maybe for another stat
}
export function rollLoot(run) {
  const kind = run.tutorial ? 'tutorial' : run.mini ? 'mini' : 'boss';
  return rollDrop(run.ctx.game, kind, run.ctx.rng || Math.random);
}

export const statHabit = s => STAT_HABIT[s];
