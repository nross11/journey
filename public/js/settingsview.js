// Settings: habits and targets, rest mode, reminders, account.
import { store, updateSettings, isGuest, exportData } from './store.js';
import { HABITS, RULES, ADVANCED, BASIC, isActive, paramsAt, kindAt, setParams, setTracked, currentRest, heroName, NAME_MAX, T as TUNE } from './rules.js';
import { addDays, weekStart, todayStr, shortDate, yearOf } from './dates.js';
import { esc, fmt, toast, statVar } from './ui.js';
import * as Push from './push.js';
import { signOut, startFresh } from './main.js';

// Target changes start next Monday, all at once, so a week never changes its targets halfway through.
const effFrom = (s, id, ws) => addDays(ws, 7);

const STEP = { days: [1, 1, 7], goal: [500, 1000, 40000], budget: [1, 0, 70] };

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
    if (on) out += habitEditor(s, h, ws, next);
    out += `<div class="hr"></div></div>`;
  }
  out += `<p class="small faint" style="margin:0">Target changes start next Monday (${esc(shortDate(next))}), all at the same time. This week keeps the targets it started with.</p></section>`;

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


  out += `<section class="group"><h2>Hero</h2>
    <div class="field" style="margin:0"><label for="heroname">Name</label><input type="text" id="heroname" maxlength="${NAME_MAX}" autocomplete="off" autocapitalize="words" value="${esc(heroName(store.settings))}"></div></section>`;

  out += `<section class="group"><h2>Account</h2>
    <p style="margin:0 0 10px">${isGuest() ? 'Using Journey without an account. Data stays on this device.' : `Signed in as ${esc(store.user.email || store.user.name || '')}.`}</p>
    ${isGuest() ? '' : `<p class="small muted" style="margin:0 0 10px">Sync: ${esc({ ok: 'up to date', offline: 'offline, will retry', error: 'last sync failed, will retry', idle: 'waiting', signedOut: 'signed out' }[store.syncState] || store.syncState)}</p>`}
    <div class="rowbtns"><button class="btn" id="export">Download my data</button><button class="btn" id="signout">${isGuest() ? 'Sign in' : 'Sign out'}</button>${app.config.preview ? '<button class="btn" id="fresh">Start fresh</button>' : ''}</div></section>
    <p class="small faint">Journey prototype. XP, levels, decay and combat numbers are first guesses to tune while testing.</p>`;
  return out;
}

function pendingHtml(next, thisWeek) {
  return `<p class="small" style="color:var(--warn);margin:-6px 0 10px">Starts Mon ${esc(shortDate(next))}. This week stays at ${esc(thisWeek)}.</p>`;
}

// What a week's setup reads as, to show what this week keeps when next week's differs.
function setupText(kind, p) {
  if (kind === 'steps') return `${fmt(p.goal)} steps a day (average)`;
  if (kind === 'cal') return `under ${fmt(p.max)} calories a day`;
  if (kind === 'drinks') return `${p.budget} drinks a week`;
  return `${p.rule ? `"${p.rule}", ` : p.goal ? `${fmt(p.goal)} steps, ` : ''}${p.days} days a week`;
}

// Editor for one habit. It edits next week's setup (changes start Monday).
function habitEditor(s, h, ws, next) {
  const id = h.id, eff = effFrom(s, id, ws);
  const cur = paramsAt(s, id, ws), nx = paramsAt(s, id, eff), kc = kindAt(s, id, ws), kn = kindAt(s, id, eff);
  const adv = kn !== 'days';
  let out = id in ADVANCED ? `<div class="seg modeseg" role="group" aria-label="How to track"><button type="button" data-mode="${id}" data-adv="0" aria-pressed="${!adv}">Daily check</button><button type="button" data-mode="${id}" data-adv="1" aria-pressed="${adv}">Track the number</button></div>` : '';
  if (kn === 'steps') out += stepper(id, 'goal', nx.goal, 'Daily step goal (weekly average)');
  else if (kn === 'drinks') out += stepper(id, 'budget', nx.budget, 'Weekly drink budget');
  else if (kn === 'cal') out += `<div class="field"><label for="calmax">Daily calorie maximum</label><input type="number" inputmode="numeric" id="calmax" value="${nx.max}"></div>`;
  else {
    if (id === 'steps') out += stepper(id, 'goal', nx.goal, 'Daily step goal');
    if (RULES[id]) {
      const list = RULES[id];
      out += `<div class="presets">${list.map(r => `<button data-for="${id}" data-rule="${esc(r)}" aria-pressed="${nx.rule === r}">${esc(r)}</button>`).join('')}</div>
        <div class="field"><label for="rule-${id}">Or your own rule</label><input type="text" id="rule-${id}" data-customrule="${id}" maxlength="80" value="${list.includes(nx.rule) ? '' : esc(nx.rule)}"></div>`;
    }
    out += stepper(id, 'days', nx.days, 'Days a week');
  }
  const a = setupText(kc, cur), b = setupText(kn, nx);
  if (a !== b) out += pendingHtml(next, a);
  return out;
}

export function bind(app, el) {
  el.querySelector('#fresh')?.addEventListener('click', () => startFresh());
  const nm = el.querySelector('#heroname');
  if (nm) nm.onchange = () => { const v = nm.value.trim(); updateSettings(s => { s.look = { ...s.look, name: v }; }); if (!v) nm.value = heroName(store.settings); };
  const T = todayStr(), ws = weekStart(T);
  el.querySelectorAll('[data-track]').forEach(i => i.onchange = () => {
    const on = i.checked, id = i.dataset.track;
    const others = HABITS.filter(h => h.id !== id && isActive(store.settings, h.id, ws)).length;
    if (!on && !others) { i.checked = true; toast('Track at least one habit.'); return; }
    updateSettings(s => setTracked(s, id, on, ws));
  });
  el.querySelectorAll('[data-step]').forEach(b => b.onclick = () => {
    const id = b.dataset.step, key = b.dataset.key, d = Number(b.dataset.d);
    const [inc, min, max] = STEP[key];
    const eff = effFrom(store.settings, id, ws);
    const cur = paramsAt(store.settings, id, eff)[key];
    const v = Math.max(min, Math.min(max, cur + d * inc));
    if (v !== cur) updateSettings(s => setParams(s, id, eff, { [key]: v }));
  });
  const setNext = (id, p) => updateSettings(s => setParams(s, id, effFrom(s, id, ws), p));
  el.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { const id = b.dataset.mode; setNext(id, { mode: b.dataset.adv === '1' ? ADVANCED[id] : BASIC[id] }); });
  el.querySelectorAll('[data-rule]').forEach(b => b.onclick = () => setNext(b.dataset.for, { rule: b.dataset.rule }));
  el.querySelectorAll('[data-customrule]').forEach(i => i.onchange = () => { const v = i.value.trim(); if (v) setNext(i.dataset.customrule, { rule: v }); });
  const cm = el.querySelector('#calmax');
  if (cm) cm.onchange = () => { const v = Math.round(Number(cm.value)); if (v > 0) setNext('eating', { max: v }); };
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
}
