// Weekly view: one row per habit with a dot per day; steps and calories show daily bars with a goal line.
import { store } from './store.js';
import { HABITS, isActive, isRestDay } from './rules.js';
import { addDays, weekStart, weekDays, shortDate, todayStr, dowLetter } from './dates.js';
import { esc, fmt, icon, statVar } from './ui.js';

export function html(app) {
  const s = store.settings, r = app.result, T = todayStr();
  const ws = app.week, W = r.week[ws];
  const days = weekDays(ws);
  const isCur = ws === weekStart(T);
  let head = `<div class="dayhead">
    <button class="iconbtn" data-wk="-7" aria-label="Previous week">${icon('left')}</button>
    <div class="title"><b>Week of ${esc(shortDate(ws))}</b><small>${isCur ? 'This week' : esc(shortDate(ws) + ' to ' + shortDate(days[6]))}</small></div>
    <button class="iconbtn" data-wk="7" aria-label="Next week" ${isCur ? 'disabled' : ''}>${icon('right')}</button></div>`;
  if (!W) return head + `<div class="banner" style="margin-top:12px"><span class="grow">No habits were tracked this week.</span></div>`;
  const pf = W.complete ? (W.perfect ? `<span class="chip perfect">${icon('gem')}Perfect week</span>` : '<span class="chip">Not a perfect week</span>')
    : (W.perfectSoFar ? `<span class="chip perfect">${icon('gem')}Perfect so far</span>` : '<span class="chip">In progress</span>');
  head += `<div class="weekhead"><div class="chips" style="margin:0">${pf}${W.restWeek ? '<span class="chip rest">Rest week</span>' : ''}${W.frozen ? '<span class="chip rest">Streaks frozen</span>' : ''}</div><span class="small muted tnum">${Math.round(Object.values(W.habits).reduce((a, h) => a + h.xp, 0))} XP this week</span></div>`;
  const rows = HABITS.filter(h => isActive(s, h.id, ws)).map(h => row(h, W.habits[h.id], days, T, s, W.complete)).join('');
  return head + `<div class="weekgrid">${rows}</div>`;
}

function status(H, complete) {
  if (H.hit) return '<span class="status hit">Target hit</span>';
  if (!complete) return `<span class="status muted">${H.kind === 'drinks' ? (H.onTrack ? 'Within budget' : 'Over budget') : H.onTrack ? 'On track' : 'In progress'}</span>`;
  return '<span class="status faint">Missed</span>';
}

function row(h, H, days, T, s, complete) {
  const k = H.kind, p = H.p;
  let body = '';
  if (k === 'steps' || k === 'cal') body = bars(H, days, T, k === 'steps' ? p.goal : p.max, k === 'steps', s);
  else {
    body = `<div class="dots">${days.map((d, i) => {
      const v = H.perDay[d];
      const fut = d > T, rest = isRestDay(s, d);
      let cls = '', txt = '';
      if (k === 'days') cls = v > 0 ? 'on' : '';
      else { if (v != null) { txt = String(v); cls = v > 0 ? 'part' : ''; } }
      if (rest && !cls) cls = 'rest';
      return `<div class="d ${d === T ? 'today' : ''} ${fut ? 'future' : ''}"><i class="${cls}">${txt}</i>${dowLetter(i)}</div>`;
    }).join('')}</div>`;
  }
  const sub = k === 'days' ? `${H.count} of ${p.days} days` : k === 'drinks' ? `${H.total} of ${p.budget} drinks` : `Average ${H.logged ? fmt(H.avg) : '–'} · goal ${k === 'steps' ? 'over' : 'under'} ${fmt(k === 'steps' ? p.goal : p.max)}`;
  return `<section class="wrow" style="${statVar(h.stat)}"><div class="head"><b>${esc(h.name)}</b>${status(H, complete)}</div>${body}
    <div class="prow" style="margin-top:8px"><span>${sub}</span><span class="tnum">${Math.round(H.xp)} XP${H.mult > 1 ? ` · ×${H.mult.toFixed(1)} streak` : ''}</span></div></section>`;
}

function bars(H, days, T, goal, higherIsBetter, s) {
  const vals = days.map(d => H.perDay[d]);
  const max = Math.max(goal * 1.25, ...vals.filter(v => v != null));
  const Wd = 320, Ht = 84, pad = 16, bw = 26, gap = (Wd - 7 * bw) / 7;
  const y = v => Ht - pad - (v / max) * (Ht - pad - 6);
  const gy = y(goal);
  let g = '';
  days.forEach((d, i) => {
    const x = i * (bw + gap) + gap / 2, v = vals[i];
    if (v != null) {
      const ok = higherIsBetter ? v >= goal : v <= goal;
      g += `<rect x="${x}" y="${y(v)}" width="${bw}" height="${Math.max(2, Ht - pad - y(v))}" rx="4" fill="${ok ? 'var(--sc)' : '#5a5466'}"><title>${fmt(v)}</title></rect>`;
    } else if (isRestDay(s, d)) {
      g += `<rect x="${x}" y="${Ht - pad - 4}" width="${bw}" height="4" rx="2" fill="var(--rest)" opacity=".6"/>`;
    }
    g += `<text x="${x + bw / 2}" y="${Ht - 2}" text-anchor="middle" font-size="11" fill="${d === T ? 'var(--parch)' : 'var(--faint)'}">${dowLetter(i)}</text>`;
  });
  g += `<line x1="0" x2="${Wd}" y1="${gy}" y2="${gy}" stroke="var(--parch)" stroke-dasharray="4 4" opacity=".55"/><text x="${Wd}" y="${gy - 4}" text-anchor="end" font-size="10.5" fill="var(--muted)">${higherIsBetter ? 'goal' : 'max'} ${fmt(goal)}</text>`;
  return `<svg class="chart" viewBox="0 0 ${Wd} ${Ht}" role="img" aria-label="Daily values this week against the goal">${g}</svg>`;
}

export function bind(app, el) {
  el.querySelectorAll('[data-wk]').forEach(b => b.onclick = () => {
    const n = addDays(app.week, Number(b.dataset.wk));
    if (n <= weekStart(todayStr())) { app.week = n; app.render(); }
  });
}
