// The daily log screen: one day with back/forward arrows, a card per habit, and the run button.
import { store, getLog, setLog, isGuest } from './store.js';
import { HABITS, HABIT, isActive, isRestDay, currentRest, STAT_NAME } from './rules.js';
import { addDays, weekStart, prettyDay, shortDate, diffDays, todayStr } from './dates.js';
import { bossName, bossAllowance } from './combat.js';
import { esc, fmt, icon, toast, bindHold, statVar } from './ui.js';
import * as Stage from './voxel.js';
import * as Push from './push.js';

export function html(app) {
  const r = app.result, s = store.settings, D = app.day, T = todayStr();
  const ws = weekStart(D), W = r.week[ws];
  const st = r.stats;
  const tracked = HABITS.filter(h => isActive(s, h.id, ws));
  const fracs = HABITS.filter(h => st[h.stat].tracked).map(h => st[h.stat].frac);
  const avgFrac = fracs.length ? fracs.reduce((a, b) => a + b, 0) / fracs.length : 0;
  const rest = isRestDay(s, D);
  const restNow = currentRest(s, T);

  let out = `<div class="dayhead">
    <button class="iconbtn" data-day="-1" aria-label="Previous day">${icon('left')}</button>
    <div class="title"><b>${esc(prettyDay(D, T))}</b><small>${D === T ? esc(shortDate(D)) : `<button class="linkbtn" data-day="today">Back to today</button>`}</small></div>
    <button class="iconbtn" data-day="1" aria-label="Next day" ${D >= T ? 'disabled' : ''}>${icon('right')}</button>
  </div>
  <section class="herostrip" id="herostrip">
    <div class="portrait" id="portrait"></div>
    <div>
      <div class="lvl">Level ${st.charLevel}</div>
      <div class="sub tnum">${fmt(st.totalXP)} XP earned</div>
      <div class="xpbar" aria-hidden="true"><i style="width:${Math.round(avgFrac * 100)}%"></i></div>
      <div class="chips">
        <span class="chip perfect" title="Weeks in a row hitting every target">${icon('gem')}<b class="tnum">${r.perfect}</b> perfect week${r.perfect === 1 ? '' : 's'}</span>
        ${restNow ? `<span class="chip rest">Resting</span>` : ''}
      </div>
    </div>
  </section>`;

  if (rest) out += `<div class="banner rest"><span class="grow">${D === T ? 'You are resting.' : 'This was a rest day.'} Logs earn no XP, streaks are frozen and there's no decay.</span></div>`;
  out += Push.bannerHtml(app);
  if (!store.game.tutorialDone && D === T) out += `<div class="banner"><span class="grow"><b>First win:</b> log anything you've done today, then play the tutorial fight at the bottom.</span></div>`;

  if (!tracked.length) out += `<div class="banner"><span class="grow">You weren't tracking any habits this week.</span></div>`;
  out += `<div class="cards">${tracked.map(h => card(app, h, W.habits[h.id], D, rest)).join('')}</div>`;
  out += runCard(app);
  return out;
}

function streakHtml(n) {
  return `<span class="streak ${n ? '' : 'zero'}" title="Weeks in a row hitting this target">${icon('flame')}${n} wk</span>`;
}

function card(app, h, H, D, rest) {
  const v = getLog(D, h.id);
  const streak = H.streakShown ?? H.streakAfter ?? 0;
  const head = `<div class="card-top"><h3>${esc(h.name)}</h3><span class="statchip" title="${STAT_NAME[h.stat]}">${h.stat}</span>${streakHtml(streak)}</div>`;
  const restNote = rest ? ' <span class="faint">(resting: no XP)</span>' : '';
  const k = H.kind, p = H.p;
  if (k === 'days') {
    const desc = h.id === 'eating' ? `Rule: ${esc(p.rule)}` : esc(h.hint);
    const segs = Array.from({ length: p.days }, (_, i) => `<i class="${i < H.count ? 'on' : ''}"></i>`).join('');
    const prog = H.count >= p.days ? `<b>Target hit</b>${H.count > p.days ? ` · ${H.count} days` : ''}` : `<b>${H.count} of ${p.days}</b> days this week`;
    const action = v ? `<div class="logged">${icon('check')}<span>Done${restNote}</span></div><button class="linkbtn" data-undo="${h.id}">Undo</button>`
      : `<button class="hold" data-hold="${h.id}" aria-label="Press and hold to log ${esc(h.name)}"><span class="fill"></span><span class="lbl"><span class="ring"></span>Hold to log</span></button>`;
    return `<article class="card ${v ? 'done' : ''}" style="${statVar(h.stat)}">${head}<div class="desc">${desc}</div>
      <div class="progress">${segs}</div><div class="prow"><span>${prog}</span><span>${p.days} days a week</span></div>
      <div class="card-action">${action}</div></article>`;
  }
  if (k === 'steps' || k === 'cal') {
    const isSteps = k === 'steps';
    const goal = isSteps ? p.goal : p.max;
    const avg = H.logged ? H.avg : 0;
    const frac = isSteps ? Math.min(1, avg / goal) : Math.min(1, avg / goal);
    const over = !isSteps && avg > goal;
    const met = v != null && (isSteps ? v >= goal : v <= goal);
    const desc = isSteps ? `Goal ${fmt(goal)} steps a day. Weekly target: average above the goal.` : `Under ${fmt(goal)} calories a day. Weekly target: average under the goal.`;
    return `<article class="card ${met ? 'done' : ''}" style="${statVar(h.stat)}">${head}<div class="desc">${desc}</div>
      <div class="bar ${over ? 'over' : ''}"><i style="width:${Math.round(frac * 100)}%"></i></div>
      <div class="prow"><span>Week average <b class="tnum">${H.logged ? fmt(avg) : '–'}</b>${H.logged ? ` (${H.logged} day${H.logged === 1 ? '' : 's'})` : ''}</span><span>${H.count} day${H.count === 1 ? '' : 's'} ${isSteps ? 'over' : 'under'}</span></div>
      <form class="card-action" data-num="${h.id}">
        <div class="num"><input type="number" inputmode="numeric" min="0" step="1" placeholder="${isSteps ? 'Steps today' : 'Calories today'}" value="${v ?? ''}" aria-label="${isSteps ? 'Steps' : 'Calories'} for this day"><button class="btn big ${v == null ? 'primary' : ''}" type="submit">${v == null ? 'Save' : 'Update'}</button></div>
      </form>
      ${v != null ? `<div class="prow" style="margin-top:6px"><span>${met ? `${icon('check').replace('<svg', '<svg style="width:14px;height:14px;vertical-align:-2px;color:var(--good)"')} ${isSteps ? 'Goal hit' : 'Under goal'}` : (isSteps ? 'Under the goal today' : 'Over the goal today')}${restNote}</span><button class="linkbtn" data-undo="${h.id}">Clear</button></div>` : ''}
    </article>`;
  }
  // drinks
  const count = v ?? 0;
  const frac = Math.min(1, H.total / Math.max(1, p.budget));
  const over = H.total > p.budget;
  return `<article class="card" style="${statVar(h.stat)}">${head}<div class="desc">Tap + for each drink. Stay within your weekly budget.</div>
    <div class="bar ${over ? 'over' : ''}"><i style="width:${Math.round(frac * 100)}%"></i></div>
    <div class="prow"><span>This week <b class="tnum">${H.total} of ${p.budget}</b></span><span>${over ? 'Over budget' : `${p.budget - H.total} left`}</span></div>
    <div class="card-action"><div class="counter">
      <button class="btn" data-drink="-1" ${count <= 0 ? 'disabled' : ''} aria-label="Remove a drink">−</button>
      <span class="count tnum" aria-label="Drinks on this day">${count}</span>
      <button class="btn plus" data-drink="1" aria-label="Add a drink">+ Drink</button>
    </div></div></article>`;
}

function runCard(app) {
  const g = store.game, r = app.result;
  if (!g.tutorialDone) return `<section class="runcard"><h2>Your first fight</h2><p class="muted small">A quick tutorial fight to learn the basics.</p><button class="btn primary big wide" data-run="tutorial">Play the tutorial fight</button></section>`;
  const ctx = { game: g, units: r.units, expected: r.expected };
  const allowed = bossAllowance(ctx);
  const dmg = g.boss.dmg;
  const todayUnits = r.dayUnits[todayStr()] || 0;
  const todayPct = Math.round(Math.min(1, todayUnits / r.expected) * 100);
  const openW = Math.max(0, allowed - dmg);
  return `<section class="runcard">
    <h2>${esc(bossName(g.boss.loop))}</h2>
    <div class="boss"><span>${Math.round(dmg * 100)}% beaten</span><span>${openW > 0.005 ? `${Math.round(openW * 100)}% open to attack` : 'Log habits to open his guard'}</span></div>
    <div class="bossbar" aria-hidden="true"><div class="hp" style="left:${(dmg * 100).toFixed(1)}%;right:0"></div><div class="open" style="left:${(dmg * 100).toFixed(1)}%;width:${(openW * 100).toFixed(1)}%"></div></div>
    <p class="muted small" style="margin:-4px 0 12px">Your real habits break his guard. ${todayPct ? `Today's logs opened ${todayPct}%.` : 'Each log today opens more.'}</p>
    <button class="btn primary big wide" data-run="run">Start a run</button>
  </section>`;
}

function logged(app, h, before, verb) {
  const gain = Math.round(app.result.stats.totalXP - before);
  const label = gain > 0 ? `${verb} ${HABIT[h].short} · +${gain} XP` : `${verb} ${HABIT[h].short}`;
  if (gain > 0) {
    const strip = document.getElementById('herostrip');
    if (strip) { const p = document.createElement('span'); p.className = 'xp-pop'; p.textContent = `+${gain} XP`; strip.append(p); setTimeout(() => p.remove(), 1200); }
    Stage.cheer();
  }
  return label;
}

export function bind(app, el) {
  const D = app.day;
  if (!Stage.mount(el.querySelector('#portrait'), 'portrait')) el.querySelector('#portrait').innerHTML = '';
  else Stage.setHero(app.look(), app.gear());

  el.querySelectorAll('[data-day]').forEach(b => b.onclick = () => {
    const d = b.dataset.day;
    app.day = d === 'today' ? todayStr() : addDays(app.day, Number(d));
    if (diffDays(app.day, todayStr()) > 0) app.day = todayStr();
    app.render();
  });
  el.querySelectorAll('[data-hold]').forEach(b => bindHold(b, () => {
    const id = b.dataset.hold, before = app.result.stats.totalXP;
    setLog(D, id, 1);
    toast(logged(app, id, before, 'Logged'), { label: 'Undo', fn: () => setLog(D, id, null) });
  }));
  el.querySelectorAll('[data-undo]').forEach(b => b.onclick = () => {
    const id = b.dataset.undo, prev = getLog(D, id);
    setLog(D, id, null);
    toast(`Removed ${HABIT[id].short}`, { label: 'Undo', fn: () => setLog(D, id, prev) });
  });
  el.querySelectorAll('form[data-num]').forEach(f => f.onsubmit = e => {
    e.preventDefault();
    const id = f.dataset.num, raw = f.querySelector('input').value.trim(), prev = getLog(D, id);
    const n = raw === '' ? null : Math.max(0, Math.round(Number(raw)));
    if (n != null && !Number.isFinite(n)) return;
    const before = app.result.stats.totalXP;
    setLog(D, id, n);
    toast(n == null ? `Cleared ${HABIT[id].short}` : logged(app, id, before, 'Saved'), { label: 'Undo', fn: () => setLog(D, id, prev) });
  });
  el.querySelectorAll('[data-drink]').forEach(b => b.onclick = () => {
    const id = 'drinking', prev = getLog(D, id), cur = prev ?? 0;
    const next = Math.max(0, cur + Number(b.dataset.drink));
    setLog(D, id, next === 0 && Number(b.dataset.drink) < 0 ? null : next);
    toast(Number(b.dataset.drink) > 0 ? `Drink added · ${next} on this day` : `Drink removed · ${next} on this day`, { label: 'Undo', fn: () => setLog(D, id, prev) });
  });
  el.querySelectorAll('[data-run]').forEach(b => b.onclick = () => app.startBattle({ tutorial: b.dataset.run === 'tutorial' }));
  Push.bindBanner(app, el);
  void isGuest;
}
