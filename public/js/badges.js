// Streak badges: one shield per tracked habit. The metal is the habit's XP multiplier tier,
// a chain links them in the weakest badge's metal, and a banner shows the full-set streak (weeks in a row with every target hit).
import { store } from './store.js';
import { HABITS, isActive, streakMult, T, STAT_NAME } from './rules.js';
import { weekStart, todayStr } from './dates.js';
import { esc, fmt } from './ui.js';

export const METALS = ['iron', 'bronze', 'silver', 'gold'];
// Streak weeks -> tier. Each week adds +10% (cap +50%): iron = none, bronze = +10-20%, silver = +30-40%, gold = +50%.
export const tierOf = streak => (streak >= 5 ? 3 : streak >= 3 ? 2 : streak >= 1 ? 1 : 0);

export const ICON = {
  exercise: '<path d="M12 2.5v12.5M8 15h8M12 15v4.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/><path d="M12 2.5l1.6 2.2v10.3h-3.2V4.7z" fill="currentColor"/><circle cx="12" cy="20.8" r="1.6" fill="currentColor"/>',
  steps: '<path d="M8 3h6v8.5l5.2 3.1c.6.4.8.9.8 1.5V19H8z" fill="currentColor"/><path d="M7 20.5h13.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  reading: '<path d="M3.5 5.5c3-.8 6-.4 8.5 1.3 2.5-1.7 5.5-2.1 8.5-1.3v13c-3-.8-6-.4-8.5 1.3-2.5-1.7-5.5-2.1-8.5-1.3z" fill="currentColor"/><path d="M12 6.8v13" stroke="#000" stroke-opacity=".35" stroke-width="1.4"/>',
  drinking: '<path d="M6.5 3h11v3.5a5.5 5.5 0 01-11 0z" fill="currentColor"/><path d="M12 12v6M8 20.5h8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  eating: '<path d="M4.5 19.5C4.5 10 10.5 4 20 4c0 9.5-6 15.5-15.5 15.5z" fill="currentColor"/><path d="M4.5 19.5L14 10" stroke="#000" stroke-opacity=".35" stroke-width="1.5" stroke-linecap="round"/>',
};
const GRAD = { iron: ['#8a8e96', '#4a4d55'], bronze: ['#e0a06a', '#8a4f26'], silver: ['#f4f7fa', '#9aa2ab'], gold: ['#ffe9a3', '#c8902c'] };
const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${Object.entries(GRAD).map(([m, [a, b]]) =>
  `<linearGradient id="bm-${m}" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${a}" stop-opacity=".85"/></linearGradient>`).join('')}</defs></svg>`;
const SHIELD = 'M32 2.5L60 11v26c0 19-12.5 30.5-28 36.5C16.5 67.5 4 56 4 37V11z';

function shield(h, streak, tier, big) {
  const m = METALS[tier];
  return `<svg class="shield ${m}" viewBox="0 0 64 76" aria-hidden="true">
    <path class="rim" d="${SHIELD}"/>
    <path class="field" d="${SHIELD}" transform="translate(32 38) scale(.8) translate(-32 -38)"/>
    <g class="ico" transform="translate(21.5 11) scale(.875)">${ICON[h.id]}</g>
    <text class="abbr" x="32" y="49.5" text-anchor="middle">${h.stat}</text>
  </svg>`;
}

// What the streak is for, in a few words (Journal).
function targetLabel(h, H) {
  const k = H.kind, p = H.p, kfmt = n => (n >= 1000 ? `${+(n / 1000).toFixed(1)}k` : fmt(n));
  if (k === 'steps') return `${kfmt(p.goal)} steps avg`;
  if (k === 'cal') return `Under ${kfmt(p.max)} cal avg`;
  if (k === 'drinks') return `${p.budget} drinks or fewer`;
  if (h.id === 'exercise') return `${p.days}+ workouts`;
  if (h.id === 'steps') return `${kfmt(p.goal)} steps, ${p.days}+ days`;
  if (p.rule) return `${p.rule}, ${p.days}+ days`;
  return `${p.days}+ days`;
}

// Progress toward this week's target, as a number and a unit.
function progress(h, H) {
  const k = H.kind, p = H.p, kfmt = n => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : fmt(n));
  if (k === 'days') return [`${H.count}/${p.days}`, h.id === 'exercise' ? 'workouts' : 'days'];
  if (k === 'steps') return [H.logged ? kfmt(H.avg) : '–', `avg / ${kfmt(p.goal)}`];
  if (k === 'cal') return [H.logged ? kfmt(H.avg) : '–', `avg / ${kfmt(p.max)}`];
  return [`${H.total}/${p.budget}`, 'drinks'];
}

// The ribbon unfurls once per week (the first time it appears), not on every re-render.
const ribbonWeeks = new Set();
function ribbonSeen(ws) {
  if (ribbonWeeks.has(ws)) return true;
  ribbonWeeks.add(ws);
  try { if (sessionStorage.getItem('journey:ribbon') === ws) return true; sessionStorage.setItem('journey:ribbon', ws); } catch { /* fine */ }
  return false;
}

export function badgeRow(app, size = 'sm') {
  const r = app.result, s = store.settings, T0 = todayStr(), ws = weekStart(T0), W = r.week[ws];
  const hs = HABITS.filter(h => isActive(s, h.id, ws) && W?.habits[h.id]);
  if (!hs.length) return '';
  const big = size === 'lg';
  const items = hs.map(h => {
    const H = W.habits[h.id], streak = H.streakShown ?? r.streak[h.id] ?? 0, tier = tierOf(streak); // counts this week once its target is hit
    return { h, H, streak, tier, pct: Math.round((streakMult(streak) - 1) * 100) };
  });
  const chain = METALS[Math.min(...items.map(i => i.tier))];
  const fullSet = W.fullSetShown ?? r.perfect ?? 0;
  const all = fullSet > 0;
  const phase = Date.now() % 24000; // keeps the gold glow's slow turn continuous across re-renders
  const cellList = items.map(({ h, H, streak, tier, pct }) => {
    const [a, b] = progress(h, H);
    const label = `${h.name}: ${streak} week streak, ${METALS[tier]}${pct ? `, +${pct}% XP` : ''}`;
    const tip = big
      ? `<b>${esc(h.name)}</b><span>${streak}-week streak · ${pct ? `+${pct}% XP on ${STAT_NAME[h.stat]}` : 'no bonus yet'}</span><span>Target: ${esc(targetLabel(h, H))}</span>`
      : `<b>${esc(h.name)}</b><span>${streak}-week streak · ${pct ? `+${pct}% XP` : 'no bonus yet'}</span><span>This week ${esc(a)} ${esc(b)}</span>`;
    return `<div class="badge ${METALS[tier]}" style="--sc:var(--${h.stat});--ph:-${phase}ms" role="button" tabindex="0" data-btip="${esc(tip)}" aria-label="${esc(label)}">
      <i class="glow" aria-hidden="true"></i>${shield(h, streak, tier, big)}
      ${big ? `<b class="bon tnum">+${pct}%<small> XP</small></b><small>${esc(h.short)}</small>` : `<span class="sn tnum">${streak}</span>`}
    </div>`;
  });
  // Small row: shields sit close, left-aligned, with a chain drooping between each pair.
  const link = `<svg class="link ${chain}" viewBox="0 0 22 20" aria-hidden="true"><path class="ln-back" d="M0 3Q11 27 22 3"/><path class="ln" d="M0 3Q11 27 22 3"/></svg>`;
  // The chains and the banner only appear while you hold a Full set bonus: a reward you see on a streak.
  const cells = big || !all ? cellList.join('') : cellList.join(link);
  if (!big) return `<div class="badgerow sm${all ? '' : ' loose'}">${DEFS}<div class="badges" style="--n:${items.length}">${cells}</div></div>`;
  if (!all) return `<div class="badgerow lg">${DEFS}<div class="badges" style="--n:${items.length}">${cells}</div></div>`;
  // Journal: the shields hang from a cloth banner that carries the full-set streak (weeks in a row with every target hit).
  const fb = all ? Math.round(T.allOnTrackBonus * 100) : 0, wk = `${fullSet} ${fullSet === 1 ? 'wk' : 'wks'}`;
  const btip = `<b>Full set</b><span>${wk} in a row with every target hit</span><span>${fb ? `+${fb}% XP on everything` : `+${Math.round(T.allOnTrackBonus * 100)}% XP on everything once every target is hit`}</span>`;
  return `<div class="badgerow lg hang">${DEFS}
    <div class="ribbon${ribbonSeen(ws) ? ' still' : ''}" role="button" tabindex="0" data-btip="${esc(btip)}" aria-label="Full set: ${wk}, +${fb}% XP"><i class="tail l"></i><i class="tail r"></i><span>Full set · ${wk} · +${fb}% XP</span></div>
    <div class="badges" style="--n:${items.length}">${cells}</div>
  </div>`;
}

// Tooltips for the small badge row: hover on desktop, tap on touch. One floating box, kept inside the screen.
let tipEl = null, tipFor = null;
function hideTip() { tipEl?.remove(); tipEl = null; tipFor = null; }
function showTip(b) {
  if (tipFor === b) return;
  hideTip(); tipFor = b;
  tipEl = document.createElement('div'); tipEl.className = 'btip'; tipEl.setAttribute('role', 'tooltip'); tipEl.innerHTML = b.dataset.btip;
  document.body.append(tipEl);
  const r = b.getBoundingClientRect(), w = tipEl.offsetWidth, vw = document.documentElement.clientWidth;
  const left = Math.max(8, Math.min(vw - w - 8, r.left + r.width / 2 - w / 2));
  tipEl.style.left = `${left}px`; tipEl.style.top = `${r.bottom + 8}px`;
  tipEl.style.setProperty('--ax', `${r.left + r.width / 2 - left}px`);
  tipEl.style.borderColor = getComputedStyle(b).getPropertyValue('--metal') || '';
}
export function bindBadges(el) {
  hideTip();
  el.querySelectorAll('[data-btip]').forEach(b => {
    b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') showTip(b); });
    b.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && tipFor === b) hideTip(); });
    b.addEventListener('click', e => { e.stopPropagation(); if (tipFor === b) hideTip(); else showTip(b); });
    b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); b.click(); } });
    b.addEventListener('blur', () => { if (tipFor === b) hideTip(); });
  });
}
if (typeof document !== 'undefined') {
  document.addEventListener('click', () => hideTip());
  window.addEventListener('scroll', () => hideTip(), { passive: true });
}
