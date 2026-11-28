// Onboarding: pick habits -> weekly targets -> eating mode -> meet your hero (random look) -> first win.
import { store, updateSettings } from './store.js';
import { HABITS, HABIT, DEFAULTS, EATING_RULES, setTracked, setParams } from './rules.js';
import { weekStart, todayStr } from './dates.js';
import { esc, fmt, icon, statVar } from './ui.js';
import * as Stage from './voxel.js';

const st = { step: 0, picks: new Set(), p: structuredClone(DEFAULTS), drinksNow: '' };

const suggestBudget = n => (n > 0 ? Math.max(0, n - Math.max(1, Math.round(n * 0.15))) : DEFAULTS.drinking.budget);

function steps() { return ['habits', 'targets', ...(st.picks.has('eating') ? ['eating'] : []), 'hero']; }

let rendering = false;
export function render(app, root) {
  if (rendering) { queueMicrotask(() => render(app, root)); return; } // a blur during re-render can re-enter
  rendering = true;
  try { draw(app, root); } finally { rendering = false; }
}

function draw(app, root) {
  const list = steps(), cur = list[st.step] || 'habits';
  let body = '', canNext = true, nextLabel = 'Next';
  if (cur === 'habits') {
    canNext = st.picks.size > 0;
    body = `<h1>What do you want to build?</h1><p class="lead">Pick the habits to track. Each one grows a stat for your hero. You can change this later.</p>
      <div class="pick">${HABITS.map(h => `<button data-pick="${h.id}" aria-pressed="${st.picks.has(h.id)}" style="${statVar(h.stat)}">
        <span class="check">${st.picks.has(h.id) ? icon('check') : ''}</span><span><b>${esc(h.name)}</b><small>${esc(h.hint)}</small></span><span class="statchip">${h.stat}</span></button>`).join('')}</div>`;
  } else if (cur === 'targets') {
    body = `<h1>Set your weekly targets</h1><p class="lead">Start easy. Bigger targets earn bigger weekly bonuses.</p>`;
    for (const id of HABITS.map(h => h.id).filter(i => st.picks.has(i) && i !== 'eating')) {
      const h = HABIT[id];
      if (id === 'drinking') {
        body += `<div class="group" style="${statVar(h.stat)}"><h2>${esc(h.name)}</h2>
          <div class="field"><label for="dnow">About how many drinks do you have in a typical week now?</label><input type="number" inputmode="numeric" min="0" id="dnow" value="${esc(st.drinksNow)}" placeholder="e.g. 10"></div>
          ${stepperHtml('drinking', 'budget', st.p.drinking.budget, 'Weekly budget (a little below what you drink now)')}</div>`;
      } else {
        const key = id === 'steps' ? 'goal' : 'days';
        body += `<div class="group" style="${statVar(h.stat)}"><h2>${esc(h.name)}</h2>${stepperHtml(id, key, st.p[id][key], id === 'steps' ? 'Daily step goal' : 'Days a week')}</div>`;
      }
    }
    if (st.picks.size === 1 && st.picks.has('eating')) body += '<p class="muted">Healthy eating is set up on the next screen.</p>';
  } else if (cur === 'eating') {
    const e = st.p.eating;
    body = `<h1>How do you want to eat healthier?</h1><p class="lead">Pick one. You can switch later (changes start the next week).</p>
      <div class="seg"><button data-emode="rule" aria-pressed="${e.mode === 'rule'}">A daily rule</button><button data-emode="cal" aria-pressed="${e.mode === 'cal'}">Calorie maximum</button></div>`;
    if (e.mode === 'rule') {
      body += `<p class="muted small">A day counts if you kept your rule.</p><div class="presets">${EATING_RULES.map(r => `<button data-rule="${esc(r)}" aria-pressed="${e.rule === r}">${esc(r)}</button>`).join('')}</div>
        <div class="field"><label for="crule">Or write your own</label><input type="text" id="crule" maxlength="80" value="${EATING_RULES.includes(e.rule) ? '' : esc(e.rule)}" placeholder="e.g. Fruit instead of dessert"></div>
        ${stepperHtml('eating', 'days', e.days, 'Days a week (we suggest at least 5)')}`;
    } else {
      body += `<p class="muted small">Enter your calories each day. A day counts if you stay under your maximum. Weekly target: your average stays under it.</p>
        <div class="field"><label for="cmax">Daily calorie maximum</label><input type="number" inputmode="numeric" id="cmax" value="${e.max}"></div>`;
    }
  } else {
    nextLabel = "Let's go";
    body = `<h1>Meet your hero</h1><p class="lead">Your hero grows from what you really do. Log what you've done today, then play your first quick fight.</p>
      <div class="stage" id="obstage" style="height:280px"></div>
      <p class="small faint">The prototype gives you a random look. A character creator comes later.</p>`;
  }
  root.innerHTML = `<div class="ob"><div class="steps">${list.map((_, i) => `<i class="${i <= st.step ? 'on' : ''}"></i>`).join('')}</div>
    <div style="margin-top:18px">${body}</div>
    <div class="foot">${st.step > 0 ? '<button class="btn" id="back">Back</button>' : ''}<button class="btn primary" id="next" ${canNext ? '' : 'disabled'}>${nextLabel}</button></div></div>`;

  if (cur === 'hero') { if (Stage.mount(root.querySelector('#obstage'), 'hero')) Stage.setHero(Stage.lookFromSeed(store.settings.look.seed), {}); }
  else Stage.unmount();

  const rerender = () => render(app, root);
  root.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { const id = b.dataset.pick; st.picks.has(id) ? st.picks.delete(id) : st.picks.add(id); rerender(); });
  root.querySelectorAll('[data-step]').forEach(b => b.onclick = () => {
    const id = b.dataset.step, key = b.dataset.key, d = Number(b.dataset.d);
    const [inc, min, max] = key === 'goal' ? [500, 1000, 40000] : key === 'budget' ? [1, 0, 70] : [1, 1, 7];
    st.p[id][key] = Math.max(min, Math.min(max, st.p[id][key] + d * inc)); rerender();
  });
  const dnow = root.querySelector('#dnow');
  if (dnow) dnow.onchange = () => { st.drinksNow = dnow.value; const n = Math.round(Number(dnow.value)); if (n >= 0 && dnow.value !== '') { st.p.drinking.budget = suggestBudget(n); rerender(); } };
  root.querySelectorAll('[data-emode]').forEach(b => b.onclick = () => { st.p.eating.mode = b.dataset.emode; rerender(); });
  root.querySelectorAll('[data-rule]').forEach(b => b.onclick = () => { st.p.eating.rule = b.dataset.rule; rerender(); });
  const cr = root.querySelector('#crule'); if (cr) cr.oninput = () => { if (cr.value.trim()) st.p.eating.rule = cr.value.trim(); };
  const cm = root.querySelector('#cmax'); if (cm) cm.oninput = () => { const v = Math.round(Number(cm.value)); if (v > 0) st.p.eating.max = v; };
  root.querySelector('#back')?.addEventListener('click', () => { st.step--; rerender(); });
  root.querySelector('#next').onclick = () => {
    if (st.step < list.length - 1) { st.step++; window.scrollTo(0, 0); rerender(); return; }
    finish(app);
  };
}

function stepperHtml(id, key, val, label) {
  return `<div class="field"><label>${esc(label)}</label><div class="stepper">
    <button data-step="${id}" data-key="${key}" data-d="-1" aria-label="Less">−</button><output class="tnum">${fmt(val)}</output>
    <button data-step="${id}" data-key="${key}" data-d="1" aria-label="More">+</button></div></div>`;
}

function finish(app) {
  const ws = weekStart(todayStr());
  updateSettings(s => {
    for (const id of st.picks) {
      setTracked(s, id, true, ws);
      const p = { ...st.p[id] };
      if (id === 'drinking' && st.drinksNow !== '') s.habits.drinking.baseline = Number(st.drinksNow);
      setParams(s, id, ws, p);
    }
    s.onboarded = true;
    s.reminders.tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  });
  app.view = 'today'; app.day = todayStr();
  app.render();
}
