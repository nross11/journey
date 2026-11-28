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
export const SKILL_UNLOCK = 3; // Skill 1 unlocks at stat level 3; ranks at 3 / 10 / 22
export const skillRank = L => (L >= 22 ? 3 : L >= 10 ? 2 : L >= SKILL_UNLOCK ? 1 : 0);
const rankMult = r => 1 + 0.2 * (r - 1);

export const BOSS = { id: 'gristle', name: 'Gristle the Boar King' };
const ROMAN = ['', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'];
export const bossName = loop => BOSS.name + (ROMAN[loop] ?? ` ${loop + 1}`);

export function newGame(units = 0) {
  return { v: 1, boss: { loop: 0, dmg: 0, unitsAtStart: units, kills: 0 }, inventory: [], equipped: {}, runs: 0, wins: 0, tutorialDone: false, updatedAt: 0 };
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

export function playerFrom(stats, game) {
  const L = s => stats[s]?.level || 1;
  const g = gearBonus(game, stats);
  const skills = [];
  for (const s of STATS) {
    if (!stats[s]?.tracked) continue;
    const rank = skillRank(L(s));
    if (rank) skills.push({ ...SKILLS[s], stat: s, rank });
  }
  const maxHP = Math.round((60 + 8 * (L('STA') - 1)) * (1 + g.STA));
  return {
    maxHP, hp: maxHP, maxEn: 5, en: 2,
    atk: (7 + 1.6 * (L('STR') - 1)) * (1 + g.STR),
    speed: L('AGI'),
    dodge: Math.min(0.3, (0.03 + 0.008 * (L('AGI') - 1)) * (1 + g.AGI)),
    fire: (10 + 2.6 * (L('INT') - 1)) * (1 + g.INT),
    heal: (12 + 3 * (L('SPI') - 1)) * (1 + g.SPI),
    skills, g,
  };
}

// ---- enemies ----
function boarling(L, i, rng) {
  const hp = Math.round((14 + 5 * (L - 1)) * (0.9 + rng() * 0.2));
  return { kind: 'boarling', name: 'Bristleback', hp, maxHP: hp, atk: 3 + 1.1 * (L - 1), speed: 2 + Math.floor(L / 4), last: null, slot: i };
}
export function makeBoss(L, loop) {
  const maxHP = Math.round((240 + 55 * (L - 1)) * Math.pow(1.35, loop));
  return { kind: 'gristle', boss: true, name: bossName(loop), loop, hp: maxHP, maxHP, atk: (5 + 1.5 * (L - 1)) * Math.pow(1.25, loop), speed: 3 + Math.floor(L / 3), last: null, buff: 0, slot: 0 };
}
function tutorialBoar() {
  return { kind: 'boarling', name: 'Piglet', hp: 16, maxHP: 16, atk: 2.5, speed: 1, last: null, slot: 0, tutorial: true };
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
// ctx: { stats, game, units, expected, rng, tutorial }
export function startRun(ctx) {
  const rng = ctx.rng || Math.random;
  const L = ctx.stats.charLevel;
  const player = playerFrom(ctx.stats, ctx.game);
  const nPacks = ctx.tutorial ? 1 : 1 + Math.floor(rng() * 3); // 1-3
  const packs = [];
  for (let p = 0; p < nPacks; p++) {
    if (ctx.tutorial) { packs.push([tutorialBoar()]); continue; }
    const n = L < 3 || rng() < 0.45 ? 1 : 2; // new heroes (no skills yet) face single boars
    packs.push(Array.from({ length: n }, (_, i) => boarling(L, i, rng)));
  }
  const run = { L, player, packs, packIndex: 0, phase: 'pack', enemies: null, round: 0, log: [], secondWindUsed: false, mendLeft: 2, loot: [], over: false, result: null, tutorial: !!ctx.tutorial, ctx };
  enterFight(run, packs[0]);
  return run;
}

export function bossAllowance(ctx) {
  const b = ctx.game.boss;
  const earned = Math.max(0, ctx.units - b.unitsAtStart) / ctx.expected;
  return Math.min(1, earned);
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
export const playerFirst = run => run.player.speed >= Math.max(...alive(run).map(e => e.speed));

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
      if (run.capHP != null && target.boss) n = Math.min(n, Math.max(0, target.hp - run.capHP));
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
  } else if (boss && run.capHP != null && boss.hp <= run.capHP) {
    ev.push({ t: 'bossRetreat' }); finishBoss(run, false, ev);
  } else if (!alive(run).length) {
    ev.push({ t: 'packClear', pack: run.packIndex });
    if (!run.tutorial && rng() < 0.3) { const it = rollLoot(run, false); run.loot.push(it); ev.push({ t: 'loot', item: it }); }
    run.phase = 'between';
    if (run.tutorial) { run.over = true; run.result = 'tutorial'; }
  } else {
    newRound(run);
  }
  return ev;
}

// After a cleared pack: go to the next pack or the boss.
export function advance(run) {
  if (run.phase !== 'between' || run.over) return null;
  run.packIndex++;
  if (run.packIndex < run.packs.length) { run.phase = 'pack'; enterFight(run, run.packs[run.packIndex]); return 'pack'; }
  const ctx = run.ctx, b = ctx.game.boss;
  const allowed = bossAllowance(ctx);
  if (allowed <= b.dmg + 0.001) { run.over = true; run.result = 'noBoss'; return 'noBoss'; }
  const boss = makeBoss(run.L, b.loop);
  boss.hp = Math.round(boss.maxHP * (1 - b.dmg));
  run.capHP = allowed >= 1 ? null : Math.round(boss.maxHP * (1 - allowed));
  run.bossStartFrac = b.dmg;
  run.phase = 'boss';
  enterFight(run, [boss]);
  return 'boss';
}

function finishBoss(run, killed, ev) {
  const b = run.ctx.game.boss, boss = run.enemies.find(e => e.boss);
  run.over = true;
  run.bossDealt = (boss.maxHP - boss.hp) / boss.maxHP - run.bossStartFrac;
  if (killed) {
    run.result = 'bossKilled';
    const it = rollLoot(run, true); run.loot.push(it); ev.push({ t: 'loot', item: it });
  } else {
    run.result = 'bossRetreat';
    if ((run.ctx.rng || Math.random)() < 0.4) { const it = rollLoot(run, false); run.loot.push(it); ev.push({ t: 'loot', item: it }); }
  }
  run.bossFrac = killed ? 1 : (boss.maxHP - boss.hp) / boss.maxHP;
  void b;
}

// Apply a finished run to the saved game state. Returns the new game object.
export function applyRun(game, run, units) {
  const g = JSON.parse(JSON.stringify(game));
  if (run.tutorial) { g.tutorialDone = true; return g; }
  g.runs++;
  if (run.result === 'dead') run.loot = []; // a lost run keeps no loot
  for (const it of run.loot) g.inventory.push(it);
  for (const it of run.loot) if (!g.equipped[it.slot]) g.equipped[it.slot] = it.id;
  if (run.result === 'bossKilled') {
    g.wins++; g.boss = { loop: g.boss.loop + 1, dmg: 0, unitsAtStart: units, kills: (g.boss.kills || 0) + 1 };
  } else if (run.result === 'bossRetreat') {
    g.boss.dmg = Math.min(1, run.bossFrac);
  } else if (run.result === 'dead' && run.phase === 'boss') {
    // Damage dealt to the boss carries over even if you fall.
    const boss = run.enemies.find(e => e.boss);
    if (boss) g.boss.dmg = Math.max(g.boss.dmg, Math.min(0.999, (boss.maxHP - boss.hp) / boss.maxHP));
  }
  return g;
}

// ---- loot ----
const TRASH_PREFIX = ['Worn', 'Patched', 'Sturdy', "Hunter's", 'Bristled', 'Mossy'];
export function rollLoot(run, fromBoss) {
  const rng = run.ctx.rng || Math.random;
  const slot = SLOTS[Math.floor(rng() * SLOTS.length)];
  const list = MODELS[slot];
  const [model, noun, stat] = list[Math.floor(rng() * list.length)];
  const loop = run.ctx.game.boss.loop;
  let pct = fromBoss ? 3 + Math.floor(rng() * 2) + Math.min(1, loop * 0.5) : 1 + Math.floor(rng() * 3);
  pct = Math.min(5, pct);
  const prefix = fromBoss ? "Boar King's" : TRASH_PREFIX[Math.floor(rng() * TRASH_PREFIX.length)];
  const req = Math.max(1, Math.round(pct * 2) - 1);
  return { id: 'i' + Date.now().toString(36) + Math.floor(rng() * 1e6).toString(36), slot, model, stat, pct, req, name: `${prefix} ${noun}`, from: fromBoss ? 'boss' : 'pack' };
}

export const statHabit = s => STAT_HABIT[s];
