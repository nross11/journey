// Settings: habits and targets, rest mode, reminders, account.
import { store, updateSettings, isGuest, exportData } from './store.js';
import { HABITS, DEFAULTS, EATING_RULES, isActive, paramsAt, setParams, setTracked, currentRest, T as TUNE } from './rules.js';
import { addDays, weekStart, todayStr, shortDate, yearOf } from './dates.js';
import { esc, fmt, toast, statVar } from './ui.js';
import * as Push from './push.js';
import { signOut } from './main.js';

const STEP = { exercise: ['days', 1, 1, 7], reading: ['days', 1, 1, 7], steps: ['goal', 500, 1000, 40000], drinking: ['budget', 1, 0, 70] };

function stepper(id, key, val, label) {
  return `<div class="field"><label>${esc(label)}</label><div class="stepper">
    <button data-step="${id}" data-key="${key}" data-d="-1" aria-label="Less">−</button><output class="tnum">${fmt(val)}</output>
    <button data-step="${id}" data-key="${key}" data-d="1" aria-label="More">+</button></div></div>`;
}

export function html(app) {
  const s = store.settings, T = todayStr(), ws = weekStart(T), next = addDays(ws, 7);
  let out = `<div class="topbar"><h1>Settings</h1></div><section class="group"><h2>Habits and targets</h2>`;
  for (const h of HABITS) {
    const on = isActive(s, h.id, ws);
    out += `<div style="${statVar(h.stat)}"><label class="toggle"><span><b>${esc(h.name)}</b> <span class="statchip">${h.stat}</span></span><input type="checkbox" data-track="${h.id}" ${on ? 'checked' : ''}></label>`;
    if (on) {
      if (h.id === 'eating') out += eatingEditor(s, ws, next);
      else {
        const p = paramsAt(s, h.id, ws), [key] = STEP[h.id];
        const label = h.id === 'steps' ? 'Daily step goal' : h.id === 'drinking' ? 'Weekly drink budget' : 'Days a week';
        out += stepper(h.id, key, p[key], label);
      }
    }
    out += `<div class="hr"></div></div>`;
  }
  out += `<p class="small faint" style="margin:0">Target changes count from this week. Eating rule and mode changes start next week.</p></section>`;

  // Rest mode
  const rest = currentRest(s, T);
  const used = app.result.freezeUsed?.[yearOf(T)] || 0;
  out += `<section class="group"><h2>Rest mode</h2>`;
  if (rest) {
    out += `<p style="margin:0 0 10px">Resting since ${esc(shortDate(rest.start))}${rest.end ? `, until ${esc(shortDate(rest.end))}` : ', no end date'}.</p><button class="btn primary" id="endrest">End rest today</button>`;
  } else {
    out += `<p class="muted small" style="margin:0 0 10px">While resting: no decay, streaks are frozen, logs earn no XP, reminders stop. Runs still work.</p>
      <div class="field"><label for="restend">Rest until (leave empty for no end date)</label><input type="date" id="restend" min="${T}"></div>
      <button class="btn primary" id="startrest">Start resting today</button>`;
  }
  out += `<p class="small faint" style="margin:10px 0 0">Streak freezes used this year: ${used} of ${TUNE.freezeWeeksPerYear} weeks. Decay pauses for as long as you rest.</p></section>`;

  out += Push.settingsHtml(app);

  out += `<section class="group"><h2>Account</h2>
    <p style="margin:0 0 10px">${isGuest() ? 'Using Journey without an account. Data stays on this device.' : `Signed in as ${esc(store.user.email || store.user.name || '')}.`}</p>
    ${isGuest() ? '' : `<p class="small muted" style="margin:0 0 10px">Sync: ${esc({ ok: 'up to date', offline: 'offline, will retry', error: 'last sync failed, will retry', idle: 'waiting', signedOut: 'signed out' }[store.syncState] || store.syncState)}</p>`}
    <div class="rowbtns"><button class="btn" id="export">Download my data</button><button class="btn" id="signout">${isGuest() ? 'Leave guest mode' : 'Sign out'}</button></div></section>
    <p class="small faint">Journey prototype. XP, levels, decay and combat numbers are first guesses to tune while testing.</p>`;
  return out;
}

function eatingEditor(s, ws, next) {
  const cur = paramsAt(s, 'eating', ws), nx = paramsAt(s, 'eating', next);
  const pending = nx.mode !== cur.mode || nx.rule !== cur.rule;
  let out = `<div class="seg" role="group" aria-label="Eating mode"><button data-emode="rule" aria-pressed="${nx.mode !== 'cal'}">Daily rule</button><button data-emode="cal" aria-pressed="${nx.mode === 'cal'}">Calorie maximum</button></div>`;
  if (nx.mode === 'cal') {
    out += `<div class="field"><label for="calmax">Daily calorie maximum</label><input type="number" inputmode="numeric" id="calmax" value="${cur.mode === 'cal' ? cur.max : nx.max}"></div>`;
  } else {
    out += `<div class="presets">${EATING_RULES.map(r => `<button data-rule="${esc(r)}" aria-pressed="${nx.rule === r}">${esc(r)}</button>`).join('')}</div>
      <div class="field"><label for="customrule">Or write your own rule</label><input type="text" id="customrule" maxlength="80" value="${EATING_RULES.includes(nx.rule) ? '' : esc(nx.rule)}" placeholder="e.g. Fruit instead of dessert"></div>`;
    out += stepper('eating', 'days', cur.days, 'Days a week');
  }
  if (pending) out += `<p class="small" style="color:var(--warn);margin:0 0 8px">Starts next week (${esc(shortDate(next))}). This week stays: ${cur.mode === 'cal' ? `under ${fmt(cur.max)} calories` : esc(cur.rule)}.</p>`;
  return out;
}

export function bind(app, el) {
  const T = todayStr(), ws = weekStart(T), next = addDays(ws, 7);
  el.querySelectorAll('[data-track]').forEach(i => i.onchange = () => {
    const on = i.checked, id = i.dataset.track;
    const others = HABITS.filter(h => h.id !== id && isActive(store.settings, h.id, ws)).length;
    if (!on && !others) { i.checked = true; toast('Track at least one habit.'); return; }
    updateSettings(s => setTracked(s, id, on, ws));
  });
  el.querySelectorAll('[data-step]').forEach(b => b.onclick = () => {
    const id = b.dataset.step, key = b.dataset.key, d = Number(b.dataset.d);
    const [, inc, min, max] = id === 'eating' ? ['days', 1, 1, 7] : STEP[id];
    const cur = paramsAt(store.settings, id, ws)[key];
    const v = Math.max(min, Math.min(max, cur + d * inc));
    if (v !== cur) updateSettings(s => setParams(s, id, ws, { [key]: v }));
  });
  el.querySelectorAll('[data-emode]').forEach(b => b.onclick = () => updateSettings(s => setParams(s, 'eating', next, { mode: b.dataset.emode })));
  el.querySelectorAll('[data-rule]').forEach(b => b.onclick = () => updateSettings(s => setParams(s, 'eating', next, { rule: b.dataset.rule, mode: 'rule' })));
  const cr = el.querySelector('#customrule');
  if (cr) cr.onchange = () => { const v = cr.value.trim(); if (v) updateSettings(s => setParams(s, 'eating', next, { rule: v, mode: 'rule' })); };
  const cm = el.querySelector('#calmax');
  if (cm) cm.onchange = () => {
    const v = Math.round(Number(cm.value)); if (!(v > 0)) return;
    // The number itself can change this week if calorie mode is already on; switching modes waits for next week.
    const cur = paramsAt(store.settings, 'eating', ws);
    updateSettings(s => setParams(s, 'eating', cur.mode === 'cal' ? ws : next, { max: v, mode: 'cal' }));
  };
  el.querySelector('#startrest')?.addEventListener('click', () => {
    const end = el.querySelector('#restend').value || null;
    updateSettings(s => { s.rest = (s.rest || []).concat({ start: T, end: end && end >= T ? end : null }); });
    Push.syncPrefs(app); toast('Resting. Take care.');
  });
  el.querySelector('#endrest')?.addEventListener('click', () => {
    updateSettings(s => {
      const r = currentRest(s, T);
      if (!r) return;
      if (r.start >= T) s.rest = s.rest.filter(x => x !== r); else r.end = addDays(T, -1);
    });
    Push.syncPrefs(app); toast('Welcome back.');
  });
  el.querySelector('#export').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportData()], { type: 'application/json' }));
    a.download = `journey-${T}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  el.querySelector('#signout').onclick = () => signOut();
  Push.bindSettings(app, el);
  void DEFAULTS;
}
