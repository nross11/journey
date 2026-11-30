// Journal: streak badges with this week's progress, then one card per habit with its weekly history.
import { store } from './store.js';
import { HABITS, HABIT, STATS, STAT_NAME, STAT_HABIT, isActive } from './rules.js';
import { addDays, weekStart, shortDate, todayStr } from './dates.js';
import { esc, fmt, statVar } from './ui.js';
import { badgeRow, bindBadges } from './badges.js';

const WEEKS = 13;

export function html(app) {
  const r = app.result, s = store.settings, T = todayStr();
  const cur = weekStart(T);
  let out = `<div class="topbar"><h1>Journal</h1></div>${badgeRow(app, 'lg')}`;
  const shown = HABITS.filter(h => isActive(s, h.id, cur) || r.weeks.some(w => w.habits[h.id]));
  if (!shown.length) return out;
  for (const h of shown) out += habitCard(h, r, cur);
  return out;
}

function weekValue(H) {
  if (!H) return null;
  if (H.kind === 'days') return { v: H.count, target: H.p.days, unit: 'days', better: 'up' };
  if (H.kind === 'steps') return { v: H.logged ? H.avg : null, target: H.p.goal, unit: 'avg steps', better: 'up' };
  if (H.kind === 'cal') return { v: H.logged ? H.avg : null, target: H.p.max, unit: 'avg calories', better: 'down' };
  return { v: H.total, target: H.p.budget, unit: 'drinks', better: 'down' };
}

// One card per habit: weekly result against target (since you started, up to 13 weeks) and the stat level it grew.
function habitCard(h, r, cur) {
  const weeks = r.weeks.filter(w => w.habits[h.id]).slice(-WEEKS);
  const vals = weeks.map(w => ({ ws: w.ws, H: w.habits[h.id], done: w.complete, wv: weekValue(w.habits[h.id]) }));
  const finished = vals.filter(o => o.done);
  // This week counts once its target is already hit, the same way the shield above counts it.
  const now = vals.find(o => !o.done && o.H.hit);
  const hits = finished.filter(o => o.H.hit).length + (now ? 1 : 0), counted = finished.length + (now ? 1 : 0);
  const best = Math.max(r.best[h.id] || 0, now?.H.streakShown || 0);
  const nums = vals.flatMap(o => [o.wv.v ?? 0, o.wv.target]);
  const max = Math.max(1, ...nums) * 1.12;
  const n = Math.max(vals.length, 4), Wd = 340, Ht = 110, padB = 18, padT = 6, slot = Wd / n, bw = Math.min(18, slot - 8);
  const y = v => Ht - padB - (v / max) * (Ht - padB - padT);
  let g = `<line x1="0" x2="${Wd}" y1="${Ht - padB}" y2="${Ht - padB}" stroke="var(--line)"/>`;
  vals.forEach((o, i) => {
    const x = i * slot + (slot - bw) / 2, v = o.wv.v ?? 0;
    const hgt = Math.max(v > 0 ? 3 : 0, Ht - padB - y(v));
    g += `<rect x="${x - 4}" y="${padT}" width="${bw + 8}" height="${Ht - padB - padT}" fill="transparent" data-tip="${esc(weekText(o))}"/>`;
    if (!o.done) g += `<path d="${barPath(x + 1, Ht - padB, bw - 2, Math.max(hgt, 3))}" fill="none" stroke="var(--sc)" stroke-width="1.6" stroke-dasharray="3 2.5" pointer-events="none"/>`;
    else if (hgt) g += `<path d="${barPath(x, Ht - padB, bw, hgt)}" fill="${o.H.hit ? 'var(--sc)' : '#5a5466'}" pointer-events="none"/>`;
    g += `<line x1="${x - 2}" x2="${x + bw + 2}" y1="${y(o.wv.target)}" y2="${y(o.wv.target)}" stroke="var(--parch)" stroke-width="2" opacity=".55" pointer-events="none"/>`;
    if (i === 0 || i === vals.length - 1 || (n > 6 && i % 4 === 0 && vals.length - 1 - i > 2)) g += `<text x="${i * slot + slot / 2}" y="${Ht - 3}" text-anchor="middle" font-size="10.5" fill="var(--faint)">${o.ws === cur ? 'This week' : esc(shortDate(o.ws))}</text>`;
  });
  const last = finished[finished.length - 1];
  const lv = vals.map(o => r.week[o.ws]?.levels?.[h.stat]).filter(x => x != null);
  const st = r.stats[h.stat];
  const from = lv[0] ?? st.level;
  return `<section class="hcard" style="${statVar(h.stat)}">
    <h3>${esc(h.name)}</h3>
    <div class="hsum tnum"><span>Hit ${hits} of ${counted} weeks</span><span>Best streak ${best} wk</span></div>
    <svg class="chart" viewBox="0 0 ${Wd} ${Ht}" role="img" aria-label="${esc(h.name)} by week">${g}</svg>
    <div class="tip-out small tnum" data-default="${esc(last ? weekText(last, true) : '')}">${esc(last ? weekText(last, true) : '')}</div>
    <div class="lvline small"><span>${STAT_NAME[h.stat]} ${from} → ${st.level}</span>${spark(lv)}</div>
  </section>`;
}

function weekText(o, isLast) {
  const wv = o.wv, when = isLast ? 'Last week' : o.done ? `Week of ${shortDate(o.ws)}` : 'This week';
  const val = wv.v == null ? 'no entries' : o.H.kind === 'days' ? `${wv.v} of ${wv.target} ${wv.unit}` : o.H.kind === 'drinks' ? `${wv.v} of ${wv.target} drinks` : `${fmt(wv.v)} ${wv.unit} (target ${fmt(wv.target)})`;
  return `${when}: ${val}`;
}

function spark(lv) {
  if (lv.length < 2) return '';
  const Wd = 90, Ht = 20, mn = Math.min(...lv), mx = Math.max(...lv, mn + 1);
  const pts = lv.map((v, i) => `${(i / (lv.length - 1) * Wd).toFixed(1)},${(Ht - 2 - (v - mn) / (mx - mn) * (Ht - 4)).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${Wd} ${Ht}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="var(--sc)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}

function barPath(x, base, w, h) { // rounded top only, anchored to the baseline
  const r = Math.min(4, w / 2, h);
  return `M${x},${base}V${base - h + r}Q${x},${base - h} ${x + r},${base - h}H${x + w - r}Q${x + w},${base - h} ${x + w},${base - h + r}V${base}Z`;
}

export function bind(app, el) {
  bindBadges(el);
  el.querySelectorAll('[data-tip]').forEach(t => {
    const show = () => { const out = t.closest('.hcard').querySelector('.tip-out'); out.textContent = t.dataset.tip; };
    t.addEventListener('pointerenter', show);
    t.addEventListener('click', show);
  });
}
