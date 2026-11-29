// The daily log screen: one day with back/forward arrows, the small hero, and a card per habit.
// Each card: name + stat level + log control, then this week's progress, then XP to the next stat level.
import { store, getLog, setLog } from './store.js';
import { HABITS, HABIT, isActive, isRestDay, currentRest, paramsAt, kindAt, STAT_NAME } from './rules.js';
import { addDays, weekStart, weekDays, prettyDay, shortDate, diffDays, todayStr, dowLetter } from './dates.js';
import { esc, fmt, icon, toast, bindHold, statVar } from './ui.js';
import * as Stage from './voxel.js';
import * as Push from './push.js';
import { badgeRow, ICON } from './badges.js';

// Trial: two card styles to compare (1 = icon buttons, 2 = hold the whole card). Stored per device only.
export const cardStyle = () => { try { return localStorage.getItem('journey:cards') === '2' ? 2 : 1; } catch { return 1; } };
const sigil = id => `<svg class="sg-ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[id]}</svg>`;

export function html(app) {
  const r = app.result, s = store.settings, D = app.day, T = todayStr();
  const ws = weekStart(D), W = r.week[ws];
  const st = r.stats;
  const tracked = W ? HABITS.filter(h => isActive(s, h.id, ws) && W.habits[h.id]) : [];
  const fracs = HABITS.filter(h => st[h.stat].tracked).map(h => st[h.stat].frac);
  const avgFrac = fracs.length ? fracs.reduce((a, b) => a + b, 0) / fracs.length : 0;
  const rest = isRestDay(s, D);
  const restNow = currentRest(s, T);

  // Character frame: the hero, level and streak badges. The date arrows sit below it because they only move the cards.
  let out = `<section class="herostrip frame" id="herostrip">
    <div class="portrait" id="portrait"></div>
    <div class="frame-info">
      <div class="lvl">Level ${st.charLevel}${restNow ? ' <span class="chip rest">Resting</span>' : ''}</div>
      <div class="xpbar" aria-hidden="true"><i style="width:${Math.round(avgFrac * 100)}%"></i></div>
      ${badgeRow(app, 'sm')}
    </div>
  </section>
  <div class="dayhead">
    <button class="iconbtn" data-day="-1" aria-label="Previous day">${icon('left')}</button>
    <div class="title"><b>${esc(prettyDay(D, T))}</b><small>${D === T ? esc(shortDate(D)) : `<button class="linkbtn" data-day="today">Back to today</button>`}</small></div>
    <button class="iconbtn" data-day="1" aria-label="Next day" ${D >= T ? 'disabled' : ''}>${icon('right')}</button>
  </div>`;

  if (rest) out += `<div class="banner rest"><span class="grow">${D === T ? 'You are resting.' : 'This was a rest day.'} Logs earn no XP, streaks are frozen and there's no decay.</span></div>`;
  out += Push.bannerHtml(app);
  if (!store.game.tutorialDone && D === T) out += `<div class="banner"><span class="grow"><b>First win:</b> log anything you've done today, then open the Battle tab for a quick tutorial fight.</span></div>`;

  if (!tracked.length) out += `<div class="banner"><span class="grow">You weren't tracking any habits this week.</span></div>`;
  app.xpPrev = app.xpPrev || {};
  out += `<div class="habits">${tracked.map(h => card(app, h, W.habits[h.id], D, T, ws, rest)).join('')}</div>`;
  return out;
}


// What a target says, for the "new target starts Monday" note.
function targetText(kind, p) {
  if (kind === 'days') return `${p.days} days a week`;
  if (kind === 'steps') return `${fmt(p.goal)} steps a day`;
  if (kind === 'cal') return `under ${fmt(p.max)} calories a day`;
  return `${p.budget} drinks a week`;
}
function pendingNote(h, ws, T) {
  const s = store.settings;
  if (ws !== weekStart(T)) return '';
  const next = addDays(ws, 7);
  const a = paramsAt(s, h.id, ws), b = paramsAt(s, h.id, next);
  const ka = kindAt(s, h.id, ws), kb = kindAt(s, h.id, next);
  const parts = [];
  if (ka !== kb) parts.push(kb === 'cal' ? 'calorie mode' : 'daily rule mode');
  if (kb === 'days' && h.id === 'eating' && a.rule !== b.rule) parts.push(`rule: ${b.rule}`);
  if (targetText(ka, a) !== targetText(kb, b)) parts.push(targetText(kb, b));
  if (!parts.length) return '';
  return `<div class="h-note">New target starts Mon: ${esc(parts.join(', '))}</div>`;
}

function weekDots(H, days, D, T, s, numbers) {
  return `<div class="wkdots" aria-hidden="true">${days.map((d, i) => {
    const v = H.perDay[d];
    let cls = '';
    if (numbers) cls = v > 0 ? 'num' : v === 0 ? 'zero' : '';
    else cls = v > 0 ? 'on' : '';
    if (!cls && isRestDay(s, d)) cls = 'rest';
    if (d > T) cls += ' future';
    if (d === D) cls += ' sel';
    return `<i class="${cls}" title="${dowLetter(i)}">${numbers && v > 0 ? v : ''}</i>`;
  }).join('')}</div>`;
}

function weekBars(H, days, D, T, goal, higherIsBetter) {
  const vals = days.map(d => H.perDay[d]);
  const max = Math.max(goal * 1.3, ...vals.filter(v => v != null));
  const Wd = 142, Ht = 24, bw = 14, gap = (Wd - 7 * bw) / 6;
  const y = v => Ht - (v / max) * Ht;
  let g = '';
  days.forEach((d, i) => {
    const x = i * (bw + gap), v = vals[i];
    if (d === D) g += `<rect x="${x + 2}" y="${Ht + 3}" width="${bw - 4}" height="2.5" rx="1.25" fill="var(--parch)"/>`;
    if (v != null) {
      const ok = higherIsBetter ? v >= goal : v <= goal;
      g += `<rect x="${x}" y="${y(v)}" width="${bw}" height="${Math.max(2, Ht - y(v))}" rx="2.5" fill="${ok ? 'var(--sc)' : '#6a6476'}"/>`;
    } else g += `<rect x="${x}" y="${Ht - 3}" width="${bw}" height="3" rx="1.5" fill="var(--line)" opacity="${d > T ? .45 : 1}"/>`;
  });
  g += `<line x1="-2" x2="${Wd + 2}" y1="${y(goal)}" y2="${y(goal)}" stroke="var(--parch)" stroke-width="1" stroke-dasharray="3 3" opacity=".6"/>`;
  return `<svg class="wkbars" viewBox="0 0 ${Wd} ${Ht + 6}" aria-hidden="true">${g}</svg>`;
}

function xpLine(app, stat) {
  const cur = app.result.stats[stat];
  const prev = app.xpPrev[stat] || cur;
  const from = prev.level === cur.level ? prev.frac : prev.level < cur.level ? prev.frac : cur.frac;
  const label = cur.need ? `<b class="tnum">${fmt(cur.into)}</b> / ${fmt(cur.need)} XP` : 'Max level';
  return `<div class="h-xp"><div class="xpthin" data-stat="${stat}" data-from="${from.toFixed(4)}" data-to="${cur.frac.toFixed(4)}" data-up="${prev.level < cur.level ? cur.level : ''}"><i style="width:${(from * 100).toFixed(1)}%"></i></div><span>${label}</span></div>`;
}

function card(app, h, H, D, T, ws, rest) {
  const s = store.settings;
  const v = getLog(D, h.id);
  const lv = app.result.stats[h.stat];
  const days = weekDays(ws);
  const k = H.kind, p = H.p;
  const restNote = rest ? ' · rest day, no XP' : '';
  let sub = '', ctl = '', week = '', prog = '', done = false;

  const v2 = cardStyle() === 2;
  let tapOpen = false, holdCard = false, undo = false;
  if (k === 'days') {
    if (h.id === 'eating') sub = esc(p.rule);
    done = v > 0;
    if (v2) { holdCard = !done; undo = done; }
    ctl = v2
      ? `<span class="sigil ${done ? 'on' : ''}" ${done ? `data-undo="${h.id}" role="button" tabindex="0" aria-label="Logged. Tap to undo"` : 'aria-hidden="true"'}>${sigil(h.id)}</span>`
      : done
        ? `<button class="sigil on" data-undo="${h.id}" aria-label="${esc(h.name)} logged. Tap to undo">${sigil(h.id)}</button>`
        : `<button class="sigil hold" data-hold="${h.id}" aria-label="Press and hold to log ${esc(h.name)}"><span class="fill"></span>${sigil(h.id)}</button>`;
    week = weekDots(H, days, D, T, s, false);
    prog = H.count >= p.days ? `<b>${H.count}/${p.days}</b> ${icon('check')}` : `<b>${H.count}/${p.days}</b>`;
  } else if (k === 'steps' || k === 'cal') {
    const isSteps = k === 'steps';
    const goal = isSteps ? p.goal : p.max;
    done = v != null && (isSteps ? v >= goal : v <= goal);
    sub = v != null ? `<b class="tnum">${fmt(v)}</b> · ${isSteps ? 'goal' : 'under'} ${fmt(goal)}` : `${isSteps ? 'Goal' : 'Under'} ${fmt(goal)} a day`;
    tapOpen = v2;
    ctl = v2
      ? `<span class="sigil ${done ? 'on' : v != null ? 'part' : ''}" aria-hidden="true">${sigil(h.id)}</span>`
      : `<button class="sigil ${done ? 'on' : v != null ? 'part' : ''}" data-numopen="${h.id}" aria-label="${esc(h.name)}${v != null ? `: ${fmt(v)}` : ''}. Tap to enter">${sigil(h.id)}</button>`;
    week = weekBars(H, days, D, T, goal, isSteps);
    prog = H.logged ? `avg <b>${fmt(H.avg)}</b>` : '';
  } else {
    const count = v ?? 0;
    const over = H.total > p.budget;
    sub = `Budget ${p.budget} a week`;
    ctl = `<div class="drinkctl"><button class="sqbtn" data-drink="-1" ${count <= 0 ? 'disabled' : ''} aria-label="Remove a drink">−</button><span class="count tnum" aria-label="Drinks on this day">${count}</span><button class="sigil" data-drink="1" aria-label="Add a drink">${sigil(h.id)}<i class="plus">+</i></button></div>`;
    week = weekDots(H, days, D, T, s, true);
    prog = `<b class="${over ? 'bad' : ''}">${H.total}/${p.budget}</b>${over ? ' over' : ''}`;
  }

  const attrs = holdCard ? `data-cardhold="${h.id}" aria-label="Press and hold to log ${esc(h.name)}"` : tapOpen ? `data-numopen="${h.id}" role="button" tabindex="0" aria-label="${esc(h.name)}. Tap to enter"` : '';
  return `<article class="habit sf ${v2 ? 'v2' : 'v1'} ${done ? 'done' : ''} ${holdCard ? 'holdable' : ''}" style="${statVar(h.stat)}" ${attrs}>
    ${holdCard ? '<span class="cardfill" aria-hidden="true"></span>' : ''}
    <div class="h-top">
      <div class="h-name"><h3>${STAT_NAME[h.stat]} <span class="lv tnum">${lv.level}</span></h3></div>
      <div class="h-ctl">${ctl}</div>
    </div>
    ${xpLine(app, h.stat)}
    <div class="h-act"><span class="h-what">${esc(h.name)}</span>${sub ? `<span class="h-sub">${sub}</span>` : ''}</div>
    <div class="h-week">${week}<span class="h-prog">${prog}${restNote ? `<span class="faint">${restNote}</span>` : ''}</span></div>
    ${pendingNote(h, ws, T)}
  </article>`;
}

// Whole-card press and hold (style 2). Scrolling cancels it: the browser takes over the touch and fires pointercancel.
function bindCardHold(card, onDone, ms = 600) {
  let start = 0, raf = 0, active = false, x0 = 0, y0 = 0;
  const set = p => card.style.setProperty('--p', p.toFixed(3));
  const stop = () => { active = false; cancelAnimationFrame(raf); set(0); };
  const tick = () => {
    if (!active) return;
    const p = Math.min(1, (performance.now() - start) / ms);
    set(p);
    if (p >= 1) { stop(); try { navigator.vibrate?.(12); } catch { /* not supported */ } onDone(); return; }
    raf = requestAnimationFrame(tick);
  };
  card.addEventListener('pointerdown', e => { if (e.button > 0 || e.target.closest('button,a,input,[data-undo]')) return; x0 = e.clientX; y0 = e.clientY; active = true; start = performance.now(); raf = requestAnimationFrame(tick); });
  card.addEventListener('pointermove', e => { if (active && Math.hypot(e.clientX - x0, e.clientY - y0) > 8) stop(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => card.addEventListener(t, stop));
  card.addEventListener('contextmenu', e => e.preventDefault());
  card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onDone(); } });
  card.tabIndex = 0;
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

// Animate each XP bar from where it was last time to where it is now (through a level-up if there was one).
function animateXP(app, el) {
  el.querySelectorAll('.xpthin').forEach(b => {
    const i = b.firstElementChild, from = Number(b.dataset.from), to = Number(b.dataset.to), up = b.dataset.up;
    if (Math.abs(from - to) < 1e-4 && !up) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!up) { i.style.width = (to * 100).toFixed(1) + '%'; return; }
      i.style.width = '100%';
      setTimeout(() => {
        i.style.transition = 'none'; i.style.width = '0%'; void i.offsetWidth; i.style.transition = '';
        i.style.width = (to * 100).toFixed(1) + '%';
        const card = b.closest('.habit');
        if (card) { const p = document.createElement('span'); p.className = 'lvl-pop'; p.textContent = `${b.dataset.stat} ${up}!`; card.append(p); setTimeout(() => p.remove(), 1600); }
      }, 650);
    }));
  });
  for (const st of ['STR', 'AGI', 'INT', 'SPI', 'STA']) { const c = app.result.stats[st]; app.xpPrev[st] = { level: c.level, frac: c.frac }; }
}

export function bind(app, el) {
  const D = app.day;
  if (!Stage.mount(el.querySelector('#portrait'), 'portrait')) el.querySelector('#portrait').innerHTML = '';
  else Stage.setHero(app.look(), app.gear());
  animateXP(app, el);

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
  el.querySelectorAll('[data-cardhold]').forEach(c => bindCardHold(c, () => {
    const id = c.dataset.cardhold, before = app.result.stats.totalXP;
    setLog(D, id, 1);
    toast(logged(app, id, before, 'Logged'), { label: 'Undo', fn: () => setLog(D, id, null) });
  }));
  el.querySelectorAll('[data-undo]').forEach(b => b.onclick = e => {
    e.stopPropagation();
    const id = b.dataset.undo, prev = getLog(D, id);
    setLog(D, id, null);
    toast(`Removed ${HABIT[id].short}`, { label: 'Undo', fn: () => setLog(D, id, prev) });
  });
  el.querySelectorAll('[data-numopen]').forEach(b => { b.onclick = () => openNum(app, D, b.dataset.numopen); b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openNum(app, D, b.dataset.numopen); } }; });
  el.querySelectorAll('[data-drink]').forEach(b => b.onclick = () => {
    const id = 'drinking', prev = getLog(D, id), cur = prev ?? 0;
    const next = Math.max(0, cur + Number(b.dataset.drink));
    setLog(D, id, next === 0 && Number(b.dataset.drink) < 0 ? null : next);
    toast(Number(b.dataset.drink) > 0 ? `Drink added · ${next} on this day` : `Drink removed · ${next} on this day`, { label: 'Undo', fn: () => setLog(D, id, prev) });
  });
  Push.bindBanner(app, el);
}

// Steps / calories entry: a small sheet with one number field.
function openNum(app, D, id) {
  const h = HABIT[id], isSteps = id === 'steps', prev = getLog(D, id), T = todayStr();
  const p = paramsAt(store.settings, id, weekStart(D)) || {}, goal = isSteps ? p.goal : p.max;
  const box = document.createElement('div'); box.className = 'sheet-wrap';
  box.innerHTML = `<div class="sheet-bg" data-close></div><section class="sheet numsheet" role="dialog" aria-label="${esc(h.name)}" style="${statVar(h.stat)}">
    <div class="sheet-head"><span class="statchip">${h.stat}</span><h2>Build ${STAT_NAME[h.stat]}</h2><button class="iconbtn" data-close aria-label="Close">✕</button></div>
    <form class="numform">
      <label class="small muted" for="numin">${esc(isSteps ? 'Steps' : 'Calories')} · ${esc(prettyDay(D, T))}${goal ? ` · ${isSteps ? 'goal' : 'under'} ${fmt(goal)}` : ''}</label>
      <input id="numin" type="number" inputmode="numeric" min="0" step="1" value="${prev ?? ''}" placeholder="0">
      <div class="numbtns">${prev != null ? '<button type="button" class="btn" data-clear>Clear</button>' : ''}<button type="submit" class="btn primary big">Save</button></div>
    </form></section>`;
  document.body.append(box); document.body.style.overflow = 'hidden';
  const close = () => { box.remove(); document.body.style.overflow = ''; };
  box.querySelectorAll('[data-close]').forEach(b => b.onclick = close);
  const input = box.querySelector('#numin'); input.focus();
  const save = n => {
    close();
    if (n === prev) return;
    const before = app.result.stats.totalXP;
    setLog(D, id, n);
    toast(n == null ? `Cleared ${h.short}` : logged(app, id, before, 'Saved'), { label: 'Undo', fn: () => setLog(D, id, prev) });
  };
  box.querySelector('[data-clear]')?.addEventListener('click', () => save(null));
  box.querySelector('form').onsubmit = e => {
    e.preventDefault();
    const raw = input.value.trim(), n = raw === '' ? null : Math.max(0, Math.round(Number(raw)));
    if (n != null && !Number.isFinite(n)) return;
    save(n);
  };
}
