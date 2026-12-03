import test from 'node:test';
import assert from 'node:assert/strict';
import { compute, newSettings, setTracked, setParams, levelInfo, remainingToday, streaksAtRisk, projectedStats } from '../public/js/rules.js';
import { startRun, act, advance, applyRun, newGame, migrateGame, tuneBoss, winRate, TUNE } from '../public/js/combat.js';
import { weekStart, addDays } from '../public/js/dates.js';

const W1 = '2026-11-02'; // a Monday
const log = (logs, day, habit, value = 1) => { logs[`${day}|${habit}`] = { day, habit, value, updatedAt: 1 }; };

function setup(habits) {
  const s = newSettings(W1);
  for (const [id, p] of Object.entries(habits)) { setTracked(s, id, true, W1); if (p) setParams(s, id, W1, p); }
  return s;
}

test('week start is Monday', () => {
  assert.equal(weekStart('2026-11-08'), '2026-11-02'); // Sunday
  assert.equal(weekStart('2026-11-02'), '2026-11-02');
});

test('daily + weekly XP for a day habit', () => {
  const s = setup({ exercise: { days: 3 } });
  const logs = {};
  log(logs, W1, 'exercise'); log(logs, addDays(W1, 2), 'exercise'); log(logs, addDays(W1, 4), 'exercise');
  const r = compute(s, logs, addDays(W1, 6));
  assert.equal(r.xp.STR, 30 + 30); // 3 x 10 daily + 30 weekly (target 3 = no extra)
  const r2 = compute(s, logs, addDays(W1, 7));
  assert.equal(r2.streak.exercise, 1);
});

test('bigger target pays a bigger weekly bonus', () => {
  const s = setup({ reading: { days: 5 } });
  const logs = {};
  for (let i = 0; i < 5; i++) log(logs, addDays(W1, i), 'reading');
  assert.equal(compute(s, logs, addDays(W1, 6)).xp.INT, 50 + 40);
});

test('streak multiplier applies in the second week', () => {
  const s = setup({ exercise: { days: 3 } });
  const logs = {};
  for (const w of [0, 7]) for (const d of [0, 1, 2]) log(logs, addDays(W1, w + d), 'exercise');
  const r = compute(s, logs, addDays(W1, 13));
  assert.equal(r.xp.STR, 66 + 66); // week 1: 60 +10% all-on-track; week 2 (in progress): 60 x1.1 streak
});

test('steps: daily goal days and weekly average', () => {
  const s = setup({ steps: { mode: 'count', goal: 7000 } });
  const logs = {};
  [8000, 6000, 9000, 7500, 7000].forEach((v, i) => log(logs, addDays(W1, i), 'steps', v));
  const r = compute(s, logs, addDays(W1, 7));
  // 4 goal days x10 + weekly avg 7500 >= 7000 -> +50
  assert.equal(r.xp.AGI, 99); // (40 + 50) +10% all-on-track
  assert.equal(r.week[W1].habits.steps.hit, true);
});

test('drinking: 60 XP for a week under budget', () => {
  const s = setup({ drinking: { mode: 'budget', budget: 7 } });
  const logs = {};
  log(logs, W1, 'drinking', 3); log(logs, addDays(W1, 3), 'drinking', 2);
  assert.equal(compute(s, logs, addDays(W1, 7)).xp.SPI, 66);
  log(logs, addDays(W1, 5), 'drinking', 5);
  assert.equal(compute(s, logs, addDays(W1, 7)).xp.SPI, 0);
});

test('basic modes: steps goal, drinking rule and eating rule count days a week', () => {
  const s = setup({ steps: null, drinking: null, eating: null });
  assert.equal(s.habits.steps.hist[0].mode, 'goal');
  assert.equal(s.habits.drinking.hist[0].days, 6);
  const logs = {};
  for (let d = 0; d < 5; d++) { log(logs, addDays(W1, d), 'steps'); log(logs, addDays(W1, d), 'eating'); }
  for (let d = 0; d < 6; d++) log(logs, addDays(W1, d), 'drinking');
  const r = compute(s, logs, addDays(W1, 7));
  for (const id of ['steps', 'drinking', 'eating']) { assert.equal(r.week[W1].habits[id].kind, 'days'); assert.equal(r.week[W1].habits[id].hit, true); }
});

test('settings saved before basic modes keep the advanced steps and drink budget', () => {
  const s = setup({});
  s.habits.steps = { active: [{ from: W1, to: null }], hist: [{ goal: 8000, from: W1 }] };
  s.habits.drinking = { active: [{ from: W1, to: null }], hist: [{ budget: 5, from: W1 }] };
  const r = compute(s, {}, addDays(W1, 2));
  assert.equal(r.week[W1].habits.steps.kind, 'steps');
  assert.equal(r.week[W1].habits.drinking.kind, 'drinks');
});

test('calorie mode', () => {
  const s = setup({ eating: { mode: 'cal', max: 2000 } });
  const logs = {};
  [1800, 1900, 2100, 1950].forEach((v, i) => log(logs, addDays(W1, i), 'eating', v));
  assert.equal(compute(s, logs, addDays(W1, 7)).xp.STA, 88);
});

test('rest days earn no XP and rest weeks freeze streaks', () => {
  const s = setup({ exercise: { days: 3 } });
  const logs = {};
  for (const d of [0, 1, 2]) log(logs, addDays(W1, d), 'exercise');
  s.rest = [{ start: addDays(W1, 7), end: addDays(W1, 13) }];
  log(logs, addDays(W1, 8), 'exercise');
  const r = compute(s, logs, addDays(W1, 14));
  assert.equal(r.xp.STR, 66); // week 1 with the all-on-track +10%; the rest week earns nothing
  assert.equal(r.streak.exercise, 1); // frozen, not broken
});

test('decay after 7 days with no log, floor level 1', () => {
  const s = setup({ exercise: { days: 3 } });
  const logs = {};
  for (let w = 0; w < 4; w++) for (const d of [0, 1, 2]) log(logs, addDays(W1, w * 7 + d), 'exercise');
  const before = compute(s, logs, addDays(W1, 27)).stats.STR.level;
  const after = compute(s, logs, addDays(W1, 27 + 14)).stats.STR.level;
  assert.ok(before >= 3, 'should level up');
  assert.ok(after < before, 'should decay');
  const long = compute(s, logs, addDays(W1, 400)).stats.STR.level;
  assert.equal(long, 1);
});

test('decay is per habit, and drinking never decays', () => {
  const s = setup({ exercise: { days: 3 }, reading: { days: 3 }, drinking: { mode: 'budget', budget: 7 } });
  const logs = {};
  for (let w = 0; w < 4; w++) for (const d of [0, 1, 2]) { log(logs, addDays(W1, w * 7 + d), 'exercise'); log(logs, addDays(W1, w * 7 + d), 'reading'); }
  for (let w = 4; w < 6; w++) for (const d of [0, 1, 2]) log(logs, addDays(W1, w * 7 + d), 'exercise'); // reading stops
  const mid = compute(s, logs, addDays(W1, 27));
  const end = compute(s, logs, addDays(W1, 41));
  assert.ok(end.stats.STR.level > mid.stats.STR.level, 'exercise keeps growing');
  assert.ok(end.stats.INT.level < mid.stats.INT.level, 'reading decays on its own');
  assert.ok(end.stats.SPI.level >= mid.stats.SPI.level, 'no drinks logged is not a reason to decay');
});

test('levels', () => {
  assert.equal(levelInfo(0).level, 1);
  assert.equal(levelInfo(19).level, 1);
  assert.equal(levelInfo(20).level, 2); // early levels are cheap: 20, 30, 40, 50, then 60
  assert.equal(levelInfo(140).level, 5);
  assert.equal(levelInfo(199).level, 5);
  assert.equal(levelInfo(200).level, 6);
  assert.equal(levelInfo(260).level, 7);
});

test('reminder helpers', () => {
  const s = setup({ exercise: { days: 3 }, drinking: { mode: 'budget' } });
  const logs = {};
  assert.deepEqual(remainingToday(s, logs, W1), ['exercise']);
  log(logs, W1, 'exercise');
  assert.deepEqual(remainingToday(s, logs, W1), []);
  const s2 = setup({ exercise: { days: 3 } });
  const l2 = {};
  for (const d of [0, 1, 2]) log(l2, addDays(W1, d), 'exercise');
  const r = compute(s2, l2, addDays(W1, 11));
  // week 2: nothing logged by Friday (4 days used), 3 needed, 3 left
  assert.deepEqual(streaksAtRisk(s2, l2, addDays(W1, 11), r), ['exercise']);
});

test('the boss is tuned to be beatable after one on-track week, at full health every run', () => {
  const s = setup({ exercise: { days: 3 }, reading: { days: 3 } });
  const logs = {};
  const start = compute(s, logs, W1);
  let game = { ...newGame(), tutorialDone: true };
  const sc = tuneBoss(projectedStats(s, start, W1), game);
  game.boss.s = sc;
  for (let d = 0; d < 7; d++) { if (d % 2 === 0) { log(logs, addDays(W1, d), 'exercise'); log(logs, addDays(W1, d), 'reading'); } }
  const after = compute(s, logs, addDays(W1, 7));
  const now = winRate(start.stats, game, sc), later = winRate(after.stats, game, sc);
  assert.ok(now < later, `stronger after a week (${now} -> ${later})`);
  assert.ok(Math.abs(later - TUNE.winTarget) < 0.15, `about the target win rate after an on-track week (${later})`);

  // A run: no loot unless the boss dies, and nothing about the boss is saved except a kill.
  let seed = 7; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const run = startRun({ stats: after.stats, game, rng });
  let guard = 0;
  while (!run.over && guard++ < 500) { if (run.phase === 'between') { advance(run); continue; } act(run, 'attack'); }
  assert.ok(['dead', 'bossKilled'].includes(run.result));
  const g2 = applyRun(game, run);
  if (run.result === 'dead') { assert.equal(g2.inventory.length, 5); assert.equal(g2.boss.s, sc); }
  else { assert.equal(g2.inventory.length, 6); assert.equal(g2.boss.loop, 1); assert.equal(g2.boss.s, null); }
});

test('old saves drop saved boss damage', () => {
  const g = migrateGame({ boss: { loop: 1, dmg: 0.6, unitsAtStart: 3, kills: 1 }, inventory: [], equipped: {}, runs: 4, wins: 1, tutorialDone: true });
  assert.equal(g.v, 5); assert.equal(g.inventory.length, 5); assert.ok(g.inventory.every(i => i.tier === 0)); assert.equal(g.mini, null); assert.equal(Object.keys(g.equipped).length, 5); assert.equal(g.boss.loop, 1); assert.equal(g.boss.s, null); assert.equal(g.boss.dmg, undefined);
});

test('v5 migration turns old drops green and keeps starter kit white', () => {
  const g = migrateGame({ v: 4, boss: { loop: 1, kills: 1, s: 3, setDay: '2026-11-30' }, inventory: [{ id: 'x', slot: 'head', model: 'helm', stat: 'STR', pct: 5, req: 9, name: "Boar King's Helm", from: 'boss' }], equipped: { head: 'x' }, runs: 1, wins: 1, tutorialDone: true });
  const x = g.inventory.find(i => i.id === 'x');
  assert.equal(x.tier, 1); assert.equal(x.pct, 5); assert.equal(x.req, 2);
  assert.equal(g.boss.s, null);
  assert.ok(g.inventory.filter(i => i.from === 'starter').every(i => i.tier === 0 && i.pct === 1));
});

test('loot: tutorial drops a green, drops land in the weakest slots, rates follow the slot rarity', async () => {
  const { rollDrop, newGame, LOOT } = await import('../public/js/combat.js');
  let seed = 7; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const g = newGame();
  assert.equal(rollDrop(g, 'tutorial', rng).tier, 1);
  let up = 0, upMini = 0, better = 0; const N = 4000;
  for (let i = 0; i < N; i++) { const it = rollDrop(g, 'boss', rng); if (it.tier >= 1) up++; else if (it.q === 1) better++; if (rollDrop(g, 'mini', rng).tier >= 1) upMini++; }
  assert.ok(Math.abs(up / N - 0.56) < 0.03, 'white -> green about 56% incl. skips');
  assert.ok(Math.abs(upMini / N - 0.28) < 0.03, 'mini boss about half');
  assert.ok(Math.abs(better / N - 0.44) < 0.03, 'slightly better white: the rest, capped at 50%');
  // one green slot: the next drop goes to a white slot
  const it = rollDrop(g, 'tutorial', rng); g.inventory.push(it); g.equipped[it.slot] = it.id;
  for (let i = 0; i < 200; i++) assert.notEqual(rollDrop(g, 'boss', rng).slot, it.slot);
  assert.equal(LOOT.tierUp[0], 0.55);
});

test('a stat skill unlocks on its first logged day, then ranks up at levels 3, 10 and 22', async () => {
  const { playerFrom, newGame, statSkillRank } = await import('../public/js/combat.js');
  const s = setup({ exercise: { days: 3 }, drinking: { mode: 'budget' } });
  const logs = {};
  let r = compute(s, logs, W1);
  assert.equal(playerFrom(r.stats, newGame()).skills.length, 0);
  log(logs, W1, 'exercise');
  logs[`${W1}|drinking`] = { day: W1, habit: 'drinking', value: 0 }; // a zero-drink day counts as logging Drinking
  r = compute(s, logs, W1);
  const ids = playerFrom(r.stats, newGame()).skills.map(k => k.id).sort();
  assert.deepEqual(ids, ['heavy', 'mend']);
  assert.equal(statSkillRank({ STR: { tracked: true, logged: true, level: 10 } }, 'STR'), 3);
  assert.equal(statSkillRank({ STR: { tracked: true, logged: true, level: 22 } }, 'STR'), 4);
});
