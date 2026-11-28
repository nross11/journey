// History: a 3-month chart per habit, plus stat levels over time (small multiples).
import { store } from './store.js';
import { HABITS, HABIT, STATS, STAT_NAME, STAT_HABIT, isActive } from './rules.js';
import { addDays, weekStart, shortDate, todayStr } from './dates.js';
import { esc, fmt, statVar } from './ui.js';

const WEEKS = 13;

export function html(app) {
  const r = app.result, s = store.settings, T = todayStr();
  const cur = weekStart(T);
  const wsList = Array.from({ length: WEEKS }, (_, i) => addDays(cur, (i - WEEKS + 1) * 7));
  const totalLogs = Object.values(store.logs).filter(l => !l.deleted).length;
  let out = `<div class="topbar"><h1>History</h1></div>
  <div class="statsrow">
    <div class="stat"><b class="tnum">${r.perfect}</b><span>Perfect weeks in a row</span></div>
    <div class="stat"><b class="tnum">${r.bestPerfect}</b><span>Best perfect run</span></div>
    <div class="stat"><b class="tnum">${fmt(totalLogs)}</b><span>Days logged</span></div>
  </div>`;
  const shown = HABITS.filter(h => wsList.some(ws => isActive(s, h.id, ws)));
  if (!shown.length) return out + '<p class="muted">Nothing tracked yet.</p>';
  for (const h of shown) out += habitChart(h, r, wsList, cur);
  out += `<div class="section-title">Stats over time</div>`;
  for (const st of STATS) {
    const hid = STAT_HABIT[st];
    if (!wsList.some(ws => isActive(s, hid, ws))) continue;
    out += levelChart(st, r, wsList);
  }
  out += `<p class="small faint">Tap a bar or point to see its value.</p>`;
  return out;
}

function weekValue(H) {
  if (!H) return null;
  if (H.kind === 'days') return { v: H.count, target: H.p.days, unit: 'days', better: 'up' };
  if (H.kind === 'steps') return { v: H.logged ? H.avg : null, target: H.p.goal, unit: 'avg steps', better: 'up' };
  if (H.kind === 'cal') return { v: H.logged ? H.avg : null, target: H.p.max, unit: 'avg calories', better: 'down' };
  return { v: H.total, target: H.p.budget, unit: 'drinks', better: 'down' };
}

function habitChart(h, r, wsList, cur) {
  const vals = wsList.map(ws => ({ ws, H: r.week[ws]?.habits[h.id] })).map(o => ({ ...o, wv: weekValue(o.H) }));
  const nums = vals.flatMap(o => o.wv ? [o.wv.v ?? 0, o.wv.target] : []);
  const max = Math.max(1, ...nums) * 1.12;
  const Wd = 340, Ht = 120, padB = 18, padT = 8, n = wsList.length, slot = Wd / n, bw = Math.min(18, slot - 6);
  const y = v => Ht - padB - (v / max) * (Ht - padB - padT);
  const hits = vals.filter(o => o.H?.hit).length;
  const unit = vals.find(o => o.wv)?.wv.unit || '';
  let g = `<line x1="0" x2="${Wd}" y1="${Ht - padB}" y2="${Ht - padB}" stroke="var(--line)"/>`;
  vals.forEach((o, i) => {
    const x = i * slot + (slot - bw) / 2;
    if (o.wv) {
      const v = o.wv.v ?? 0;
      const tip = `Week of ${shortDate(o.ws)}: ${o.wv.v == null ? 'no logs' : fmt(v) + ' ' + o.wv.unit} (target ${fmt(o.wv.target)})${o.H.hit ? ', hit' : ''}`;
      const hgt = Math.max(v > 0 ? 3 : 0, Ht - padB - y(v));
      g += `<rect x="${x - 3}" y="${padT}" width="${bw + 6}" height="${Ht - padB - padT}" fill="transparent" data-tip="${esc(tip)}"/>`;
      if (hgt) g += `<path d="${barPath(x, Ht - padB, bw, hgt)}" fill="${o.H.hit ? 'var(--sc)' : '#5a5466'}" pointer-events="none"/>`;
      g += `<line x1="${x - 2}" x2="${x + bw + 2}" y1="${y(o.wv.target)}" y2="${y(o.wv.target)}" stroke="var(--parch)" stroke-width="2" opacity=".6" pointer-events="none"/>`;
    }
    if (i % 4 === 0 || o.ws === cur) g += `<text x="${i * slot + slot / 2}" y="${Ht - 3}" text-anchor="middle" font-size="10.5" fill="var(--faint)">${o.ws === cur ? 'now' : esc(shortDate(o.ws))}</text>`;
  });
  return `<section class="hcard" style="${statVar(h.stat)}"><h3>${esc(h.name)}<small>${hits} of ${vals.filter(o => o.wv).length} weeks hit · ${esc(unit)}</small></h3>
    <div class="legend"><span><i></i>Target hit</span><span><i style="background:#5a5466"></i>Missed or in progress</span><span><i style="background:var(--parch);height:2px;opacity:.6"></i>Target</span></div>
    <svg class="chart" viewBox="0 0 ${Wd} ${Ht}" role="img" aria-label="${esc(h.name)} by week for the last 3 months">${g}</svg>
    <div class="small muted tip-out" aria-live="polite">&nbsp;</div></section>`;
}

function barPath(x, base, w, h) { // rounded top only, anchored to the baseline
  const r = Math.min(4, w / 2, h);
  return `M${x},${base}V${base - h + r}Q${x},${base - h} ${x + r},${base - h}H${x + w - r}Q${x + w},${base - h} ${x + w},${base - h + r}V${base}Z`;
}

function levelChart(st, r, wsList) {
  const pts = wsList.map(ws => ({ ws, v: r.week[ws]?.levels?.[st] ?? null }));
  const vs = pts.filter(p => p.v != null).map(p => p.v);
  const max = Math.max(5, ...vs) + 1;
  const Wd = 340, Ht = 70, pad = 8, slot = Wd / wsList.length;
  const y = v => Ht - pad - (v - 1) / (max - 1) * (Ht - pad * 2);
  let d = '', dots = '';
  pts.forEach((p, i) => {
    if (p.v == null) return;
    const x = i * slot + slot / 2;
    d += (d ? 'L' : 'M') + x + ',' + y(p.v);
    dots += `<circle cx="${x}" cy="${y(p.v)}" r="10" fill="transparent" data-tip="Week of ${esc(shortDate(p.ws))}: level ${p.v}"/>`;
  });
  const last = vs.length ? vs[vs.length - 1] : 1;
  return `<section class="hcard" style="${statVar(st)}"><h3>${STAT_NAME[st]}<small>level ${last} now · from ${esc(HABIT[STAT_HABIT[st]].name.toLowerCase())}</small></h3>
    <svg class="chart" viewBox="0 0 ${Wd} ${Ht}" role="img" aria-label="${STAT_NAME[st]} level by week">
      <line x1="0" x2="${Wd}" y1="${Ht - pad}" y2="${Ht - pad}" stroke="var(--line)"/>
      <path d="${d}" fill="none" stroke="var(--sc)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${dots}</svg>
    <div class="small muted tip-out" aria-live="polite">&nbsp;</div></section>`;
}

export function bind(app, el) {
  el.querySelectorAll('[data-tip]').forEach(t => {
    const show = () => { const out = t.closest('.hcard').querySelector('.tip-out'); out.textContent = t.dataset.tip; };
    t.addEventListener('pointerenter', show);
    t.addEventListener('click', show);
  });
}
