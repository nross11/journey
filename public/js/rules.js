// Journey rules engine: habits, XP, levels, streaks, perfect weeks, rest mode, decay
// and boss progress. Pure functions only, shared by the app and the Worker.
// Every number marked GUESS is a starting guess from the design doc, to tune in testing.

import { addDays, diffDays, weekStart, weekDays, yearOf } from './dates.js';

export const HABITS = [
  { id: 'exercise', stat: 'STR', name: 'Exercise', short: 'Exercise', kind: 'days', hint: 'Any workout: lifting, cardio, sport, yoga, pilates…' },
  { id: 'steps', stat: 'AGI', name: 'Steps', short: 'Steps', kind: 'steps', hint: 'Hit a daily step goal.' },
  { id: 'reading', stat: 'INT', name: 'Reading', short: 'Reading', kind: 'days', hint: 'A reading session. You decide what counts.' },
  { id: 'drinking', stat: 'SPI', name: 'Healthy drinking', short: 'Drinking', kind: 'drinks', hint: 'Keep a daily drinking rule: no alcohol, a water goal, no soda…' },
  { id: 'eating', stat: 'STA', name: 'Healthy eating', short: 'Eating', kind: 'eating', hint: 'Keep a daily eating rule.' },
];
export const HABIT = Object.fromEntries(HABITS.map(h => [h.id, h]));
export const STATS = ['STR', 'AGI', 'INT', 'SPI', 'STA'];
export const STAT_NAME = { STR: 'Strength', AGI: 'Agility', INT: 'Intellect', SPI: 'Spirit', STA: 'Stamina' };
export const STAT_HABIT = Object.fromEntries(HABITS.map(h => [h.stat, h.id]));

// Steps, drinking and eating each have a basic mode (a day counts if you hit the goal or kept the rule; target is days a week)
// and an advanced mode (enter a number: step count with a weekly average, drinks against a weekly budget, calories under a maximum).
// Settings saved before basic modes existed have no `mode` for steps/drinking, so they stay advanced (Nick's own setup).
export const DEFAULTS = {
  exercise: { days: 3 },
  steps: { goal: 7000, days: 5 },
  reading: { days: 3 },
  drinking: { budget: 7, rule: 'No alcohol', days: 6 },
  eating: { mode: 'rule', rule: 'No sugary snacks', days: 5, max: 2200 },
};
// What a new habit starts with (setup, or switching a habit on in Settings): the basic mode.
export const START = {
  exercise: { days: 3 },
  steps: { mode: 'goal', goal: 7000, days: 5 },
  reading: { days: 3 },
  // Budget 7 a week: under the NIAAA heavy-drinking line for everyone (8+ a week for women, 15+ for men).
  drinking: { mode: 'rule', rule: 'No alcohol', days: 6, budget: 7 },
  eating: { mode: 'rule', rule: 'No sugary snacks', days: 5, max: 2200 },
};
export const ADVANCED = { steps: 'count', drinking: 'budget', eating: 'cal' };
export const BASIC = { steps: 'goal', drinking: 'rule', eating: 'rule' };
export const EATING_RULES = ['No sugary snacks', 'Vegetables with every meal', 'Cook at home', 'No fast food', 'No eating after 8 PM'];
export const DRINK_RULES = ['No alcohol', 'One drink max', 'Hit my water goal', 'No soda'];
export const RULES = { eating: EATING_RULES, drinking: DRINK_RULES };
export const isAdvanced = p => p.mode === 'count' || p.mode === 'budget' || p.mode === 'cal';

// ---- tuning (all GUESSES) ----
export const T = {
  dailyXP: 10,
  weeklyBase: 30, weeklyPerDayAbove3: 5,
  stepsWeeklyBase: 30, stepsWeeklyPer1kAbove3k: 5, // 7,000 steps -> +50
  calWeeklyBonus: 50,
  drinkWeeklyXP: 60,
  streakStep: 0.10, streakCap: 0.50,
  allOnTrackBonus: 0.10, // full set: a finished week with every target hit earns +10% on all of that week's XP
  avgMinLoggedDays: 4, // steps/calorie weekly average needs at least this many logged days
  restWeekMinDays: 4, // a week with this many rest days counts as a rest week
  freezeWeeksPerYear: 4,
  decayAfterDays: 7,
  levelCap: 30,
  untrackedLevel: 1,
  expectedUnits: { steps: 5, cal: 5, drinks: 7 }, // on-track "boss units" per week
};

// XP to go from L to L+1. Cheap first levels so the first days feel quick, then flat 60 so every on-track week
// grows you about the same (Nick, 2026-11-29; early levels 2026-12-02).
const EARLY_COST = [0, 20, 30, 40, 50];
export const levelCost = L => EARLY_COST[L] ?? 60;
const CUM = [0, 0]; // CUM[L] = total XP needed to reach level L
for (let L = 2; L <= T.levelCap; L++) CUM[L] = CUM[L - 1] + levelCost(L - 1);
export const maxXP = CUM[T.levelCap];
export const cumXP = L => CUM[L] ?? maxXP; // total XP needed to reach level L

export function levelInfo(xp) {
  let L = 1;
  while (L < T.levelCap && xp >= CUM[L + 1]) L++;
  const into = xp - CUM[L];
  const need = L < T.levelCap ? levelCost(L) : 0;
  return { level: L, into: Math.floor(into), need, frac: need ? into / need : 1 };
}

// ---- hero name ----
// Heroes without a chosen name (older setups) get one picked from their look seed, so it stays the same.
export const HERO_NAMES = ['Aldric', 'Brenna', 'Corin', 'Dara', 'Edda', 'Fenn', 'Garrick', 'Hale', 'Isolde', 'Jory', 'Kestrel', 'Liora',
  'Maren', 'Nell', 'Orrin', 'Rowan', 'Sable', 'Tamsin', 'Ulric', 'Vesna', 'Wren', 'Yara', 'Bram', 'Ilse'];
export const heroName = s => (s?.look?.name || '').trim() || HERO_NAMES[Math.abs(s?.look?.seed || 0) % HERO_NAMES.length];
export const NAME_MAX = 24;

// ---- settings helpers ----
export function newSettings(today) {
  return {
    v: 1, createdDay: today, onboarded: false, habits: {}, rest: [],
    reminders: { on: true, time: '20:00', streak: false, recap: false },
    look: { seed: Math.floor(Math.random() * 1e9) },
    updatedAt: 0,
  };
}

export function isActive(settings, id, ws) {
  const h = settings.habits[id];
  if (!h || !h.active) return false;
  return h.active.some(r => r.from <= ws && (r.to == null || r.to > ws));
}
export const isTracked = (settings, id, today) => isActive(settings, id, weekStart(today));
export const trackedHabits = (settings, today) => HABITS.filter(h => isTracked(settings, h.id, today)).map(h => h.id);

export function paramsAt(settings, id, ws) {
  const hist = settings.habits[id]?.hist || [];
  let p = null;
  for (const e of hist) if (e.from <= ws) p = e;
  return { ...DEFAULTS[id], ...(p || hist[0] || {}) };
}

// Kind for a habit in a given week ('days' | 'steps' | 'drinks' | 'cal').
export function kindAt(settings, id, ws) {
  const k = HABIT[id].kind, mode = paramsAt(settings, id, ws).mode;
  if (k === 'eating') return mode === 'cal' ? 'cal' : 'days';
  if (k === 'steps') return mode === 'goal' ? 'days' : 'steps';
  if (k === 'drinks') return mode === 'rule' ? 'days' : 'drinks';
  return k;
}
export const modeOf = (settings, id, ws) => {
  const k = kindAt(settings, id, ws);
  return k === 'days' ? (BASIC[id] || 'days') : ADVANCED[id];
};

// Set new params for a habit. `from` is a week start. Same-week entries are replaced.
export function setParams(settings, id, from, params) {
  const h = settings.habits[id] || (settings.habits[id] = { active: [], hist: [] });
  const cur = paramsAt(settings, id, from);
  const next = { ...cur, ...params, from };
  h.hist = h.hist.filter(e => e.from !== from);
  h.hist.push(next);
  h.hist.sort((a, b) => a.from.localeCompare(b.from));
}

export function setTracked(settings, id, on, ws) {
  const h = settings.habits[id] || (settings.habits[id] = { active: [], hist: [] });
  const open = h.active.find(r => r.to == null);
  if (on && !open) {
    const same = h.active.find(r => r.to === ws); // re-enabled in the same week
    if (same) same.to = null; else h.active.push({ from: ws, to: null });
    if (!h.hist.length) h.hist.push({ ...START[id], from: ws });
  } else if (!on && open) {
    if (open.from >= ws) h.active = h.active.filter(r => r !== open); else open.to = ws;
  }
}

export function isRestDay(settings, day) {
  return (settings.rest || []).some(r => r.start <= day && (r.end == null || day <= r.end));
}
export function currentRest(settings, today) {
  return (settings.rest || []).find(r => r.start <= today && (r.end == null || today <= r.end)) || null;
}

export function weeklyBonus(kind, p) {
  if (kind === 'days') return T.weeklyBase + T.weeklyPerDayAbove3 * Math.max(0, p.days - 3);
  if (kind === 'steps') return T.stepsWeeklyBase + T.stepsWeeklyPer1kAbove3k * Math.max(0, Math.floor((p.goal - 3000) / 1000));
  if (kind === 'cal') return T.calWeeklyBonus;
  if (kind === 'drinks') return T.drinkWeeklyXP;
  return 0;
}
export const streakMult = s => 1 + Math.min(T.streakCap, T.streakStep * s);

function expectedUnits(kind, p) {
  if (kind === 'days') return p.days;
  return T.expectedUnits[kind] || 0;
}

// logs: { 'YYYY-MM-DD|habit': {day, habit, value, deleted} }
export function indexLogs(logs) {
  const idx = {};
  for (const h of HABITS) idx[h.id] = {};
  for (const k in logs) {
    const r = logs[k];
    if (!r || r.deleted || !idx[r.habit]) continue;
    idx[r.habit][r.day] = r.value;
  }
  return idx;
}

// The whole simulation. Walks every day from the first tracked week to today.
export function compute(settings, logs, today) {
  const idx = indexLogs(logs);
  const thisWeek = weekStart(today);
  // Stats with at least one logged day (any drink count counts for Drinking): their first skill is unlocked.
  const logged = {};
  for (const h of HABITS) if (Object.values(idx[h.id]).some(v => h.id === 'drinking' ? v != null : v > 0)) logged[h.stat] = true;
  const xp = { STR: 0, AGI: 0, INT: 0, SPI: 0, STA: 0 };
  const streak = {}, best = {};
  const weeks = [];
  const dayUnits = {};
  let units = 0, perfect = 0, bestPerfect = 0;
  const freezeUsed = {};
  let startWeek = null;
  for (const h of HABITS) for (const r of settings.habits[h.id]?.active || []) if (!startWeek || r.from < startWeek) startWeek = r.from;
  const empty = { xp, logged, stats: statSummary(xp, settings, today, logged), streak, best, weeks, units: 0, dayUnits, perfect: 0, bestPerfect: 0, expected: 0, week: {} };
  if (!startWeek || startWeek > thisWeek) return empty;

  const add = (stat, n) => { xp[stat] = Math.min(maxXP, xp[stat] + n); };
  const lastActive = {}; // per habit: last day it was logged (or a rest day)

  for (let ws = startWeek; ws <= thisWeek; ws = addDays(ws, 7)) {
    const all7 = weekDays(ws);
    const days = all7.filter(d => d <= today);
    const complete = all7[6] < today;
    const restDays = all7.filter(d => isRestDay(settings, d)).length;
    const restWeek = restDays >= T.restWeekMinDays;
    const active = HABITS.filter(h => isActive(settings, h.id, ws));
    const W = { ws, complete, restWeek, restDays, habits: {}, perfect: false };

    for (const h of active) {
      const kind = kindAt(settings, h.id, ws);
      const p = paramsAt(settings, h.id, ws);
      const s = streak[h.id] || 0;
      W.habits[h.id] = { kind, p, mult: streakMult(s), streakBefore: s, count: 0, logged: 0, total: 0, xp: 0, perDay: {}, hit: false, bonusGiven: false, target: kind === 'days' ? p.days : null };
    }

    for (const day of days) {
      const rest = isRestDay(settings, day);
      for (const h of active) { if (lastActive[h.id] == null) lastActive[h.id] = ws; if (rest || W.habits[h.id].kind === 'drinks') lastActive[h.id] = day; }
      let du = 0;
      for (const h of active) {
        const H = W.habits[h.id], v = idx[h.id][day];
        if (v != null) { H.perDay[day] = v; lastActive[h.id] = day; }
        const give = n => { if (!rest) { const g = n * H.mult; add(h.stat, g); H.xp += g; } };
        if (H.kind === 'days') {
          if (v != null && v > 0) {
            H.count++; give(T.dailyXP); if (!rest) du++;
            if (H.count === H.p.days && !rest) { give(weeklyBonus('days', H.p)); H.bonusGiven = true; }
          }
        } else if (H.kind === 'steps') {
          if (v != null) { H.logged++; H.total += v; if (v >= H.p.goal) { H.count++; give(T.dailyXP); if (!rest) du++; } }
        } else if (H.kind === 'cal') {
          if (v != null) { H.logged++; H.total += v; if (v <= H.p.max) { H.count++; give(T.dailyXP); if (!rest) du++; } }
        } else if (H.kind === 'drinks') {
          if (v != null) H.total += v;
          if (!rest && H.total <= H.p.budget) du++;
        }
      }
      units += du; dayUnits[day] = du;
      // Decay, per habit: after 7 days without a log of that habit (rest days count), its stat loses a level per week.
      // Drinking never decays: not logging a drink means you didn't drink.
      for (const h of active) {
        const gap = diffDays(day, lastActive[h.id]);
        if (gap >= T.decayAfterDays && gap % 7 === 0) {
          const li = levelInfo(xp[h.stat]);
          xp[h.stat] = li.level > 1 ? Math.max(0, xp[h.stat] - levelCost(li.level - 1)) : 0;
        }
      }
    }

    // Weekly results
    let allHit = active.length > 0;
    for (const h of active) {
      const H = W.habits[h.id];
      H.avg = H.logged ? H.total / H.logged : 0;
      // Only day-count targets can be hit mid-week; averages and the drink budget are settled when the week ends.
      if (H.kind === 'days') H.hit = H.count >= H.p.days;
      else if (!complete) H.hit = false;
      else if (H.kind === 'steps') H.hit = H.logged >= T.avgMinLoggedDays && H.avg >= H.p.goal;
      else if (H.kind === 'cal') H.hit = H.logged >= T.avgMinLoggedDays && H.avg <= H.p.max;
      else if (H.kind === 'drinks') H.hit = H.total <= H.p.budget;
      H.onTrack = H.kind === 'drinks' ? H.total <= H.p.budget
        : H.kind === 'steps' ? (H.logged ? H.avg >= H.p.goal : false)
        : H.kind === 'cal' ? (H.logged ? H.avg <= H.p.max : false) : H.hit;
      if (complete && H.kind !== 'days' && H.hit && !restWeek) {
        const g = weeklyBonus(H.kind, H.p) * H.mult; add(h.stat, g); H.xp += g; H.bonusGiven = true;
      }
      if (!(complete ? H.hit : H.hit || H.onTrack)) allHit = false;
    }
    if (complete && allHit && !restWeek) {
      W.allBonus = 0;
      for (const h of active) { const H = W.habits[h.id], g = H.xp * T.allOnTrackBonus; add(h.stat, g); H.xp += g; W.allBonus += g; }
    }

    if (complete) {
      const yr = yearOf(ws);
      const freeze = restWeek && (freezeUsed[yr] || 0) < T.freezeWeeksPerYear;
      if (freeze) freezeUsed[yr] = (freezeUsed[yr] || 0) + 1;
      W.frozen = freeze;
      for (const h of active) {
        const H = W.habits[h.id];
        if (!freeze) streak[h.id] = H.hit ? (streak[h.id] || 0) + 1 : 0;
        best[h.id] = Math.max(best[h.id] || 0, streak[h.id] || 0);
        H.streakAfter = streak[h.id] || 0;
      }
      if (!freeze) perfect = allHit ? perfect + 1 : 0;
      bestPerfect = Math.max(bestPerfect, perfect);
      W.perfect = allHit;
    } else {
      // Current week: show the streak including this week once its target is already hit.
      for (const h of active) {
        const H = W.habits[h.id];
        H.streakShown = (streak[h.id] || 0) + (H.kind === 'days' && H.hit ? 1 : 0);
      }
      W.perfectSoFar = allHit;
      // Full-set streak as shown: finished full-set weeks in a row, plus this week once every target is already hit.
      W.fullSetShown = perfect + (active.length && active.every(h => W.habits[h.id].hit) ? 1 : 0);
    }
    W.levels = Object.fromEntries(STATS.map(s => [s, levelInfo(xp[s]).level]));
    weeks.push(W);
  }

  // Expected boss units for one on-track week, from this week's settings.
  let expected = 0;
  for (const h of HABITS) if (isActive(settings, h.id, thisWeek)) expected += expectedUnits(kindAt(settings, h.id, thisWeek), paramsAt(settings, h.id, thisWeek));

  return {
    xp, logged, stats: statSummary(xp, settings, today, logged), streak, best, weeks, units, dayUnits,
    perfect, bestPerfect, expected: Math.max(1, expected),
    week: Object.fromEntries(weeks.map(w => [w.ws, w])),
    freezeUsed,
  };
}

export function statSummary(xp, settings, today, logged = {}) {
  const out = {};
  let sum = 0, n = 0; // sum of tracked levels, counting partial levels
  for (const s of STATS) {
    const tracked = isTracked(settings, STAT_HABIT[s], today);
    const li = levelInfo(xp[s] || 0);
    const level = tracked ? li.level : T.untrackedLevel;
    out[s] = { ...li, level, tracked, xp: xp[s] || 0, logged: !!logged[s] };
    if (tracked) { sum += level + (li.need ? li.frac : 0); n++; }
  }
  // Character level = average tracked stat level, partial levels included, so the pane bar fills steadily.
  const avg = n ? sum / n : 1;
  out.charLevel = Math.min(T.levelCap, Math.floor(avg));
  const atCap = out.charLevel >= T.levelCap;
  out.charNeed = n ? n * levelCost(out.charLevel) : 0; // XP across your tracked stats from this level to the next
  out.charInto = atCap ? out.charNeed : Math.floor((avg - out.charLevel) * out.charNeed);
  out.charFrac = atCap ? 1 : avg - out.charLevel;
  out.totalXP = STATS.reduce((a, s) => a + (xp[s] || 0), 0);
  return out;
}

// Habits still worth logging today (used by the evening reminder).
export function remainingToday(settings, logs, today) {
  if (isRestDay(settings, today)) return [];
  const idx = indexLogs(logs), ws = weekStart(today);
  const out = [];
  for (const h of HABITS) {
    if (!isActive(settings, h.id, ws) || kindAt(settings, h.id, ws) === 'drinks') continue;
    if (idx[h.id][today] != null) continue;
    const kind = kindAt(settings, h.id, ws), p = paramsAt(settings, h.id, ws);
    if (kind === 'days') {
      const count = weekDays(ws).filter(d => d <= today && idx[h.id][d] > 0).length;
      if (count >= p.days) continue;
    }
    out.push(h.id);
  }
  return out;
}

// Day-count habits whose weekly target needs a log on every remaining day (including today).
export function streaksAtRisk(settings, logs, today, result) {
  const idx = indexLogs(logs), ws = weekStart(today);
  const left = 7 - diffDays(today, ws);
  const out = [];
  for (const h of HABITS) {
    if (!isActive(settings, h.id, ws) || kindAt(settings, h.id, ws) !== 'days') continue;
    if ((result?.streak?.[h.id] || 0) < 1) continue;
    const p = paramsAt(settings, h.id, ws);
    const count = weekDays(ws).filter(d => d <= today && idx[h.id][d] > 0).length;
    const need = p.days - count;
    if (need > 0 && need >= left && idx[h.id][today] == null) out.push(h.id);
  }
  return out;
}

// XP one fully on-track week would earn for a habit (used to tune the boss a week ahead).
export function onTrackWeekXP(settings, id, ws, streak = 0) {
  const kind = kindAt(settings, id, ws), p = paramsAt(settings, id, ws);
  const days = kind === 'days' ? p.days : kind === 'steps' ? 7 : kind === 'cal' ? T.avgMinLoggedDays + 1 : 0;
  return (T.dailyXP * days + weeklyBonus(kind, p)) * streakMult(streak);
}

// Stats as they'd be after `weeks` more of fully on-track play from today (default one week).
export function projectedStats(settings, result, today, weeks = 1) {
  const ws = weekStart(today);
  const xp = { ...result.xp };
  for (const h of HABITS) if (isActive(settings, h.id, ws)) xp[h.stat] = Math.min(maxXP, xp[h.stat] + weeks * onTrackWeekXP(settings, h.id, ws, result.streak[h.id] || 0));
  return statSummary(xp, settings, today, result.logged);
}
