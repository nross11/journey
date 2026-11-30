// Onboarding: pick habits -> weekly targets (daily check by default, or track the number per habit) -> meet your hero (random look) -> first win.
import { store, updateSettings } from './store.js';
import { HABITS, HABIT, START, RULES, ADVANCED, BASIC, setTracked, setParams } from './rules.js';
import { weekStart, todayStr } from './dates.js';
import { esc, fmt, icon, statVar } from './ui.js';
import * as Stage from './voxel.js';

const st = { step: 0, picks: new Set(), p: structuredClone(START), adv: {}, drinksNow: '' };

const suggestBudget = n => (n > 0 ? Math.max(0, n - Math.max(1, Math.round(n * 0.15))) : START.drinking.budget);

function steps() { return ['habits', 'targets', 'hero']; }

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
    for (const id of HABITS.map(h => h.id).filter(i => st.picks.has(i))) body += targetGroup(id);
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
  root.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { st.adv[b.dataset.mode] = b.dataset.adv === '1'; rerender(); });
  root.querySelectorAll('[data-rule]').forEach(b => b.onclick = () => { st.p[b.dataset.for].rule = b.dataset.rule; rerender(); });
  root.querySelectorAll('[data-crule]').forEach(i => i.oninput = () => { if (i.value.trim()) st.p[i.dataset.crule].rule = i.value.trim(); });
  const cm = root.querySelector('#cmax'); if (cm) cm.oninput = () => { const v = Math.round(Number(cm.value)); if (v > 0) st.p.eating.max = v; };
  root.querySelector('#back')?.addEventListener('click', () => { st.step--; rerender(); });
  root.querySelector('#next').onclick = () => {
    if (st.step < list.length - 1) { st.step++; window.scrollTo(0, 0); rerender(); return; }
    finish(app);
  };
}

// One habit's targets. Steps, drinking and eating can be a daily check or track the number.
function targetGroup(id) {
  const h = HABIT[id], p = st.p[id], adv = !!st.adv[id], canAdv = id in ADVANCED;
  let out = `<div class="group" style="${statVar(h.stat)}"><div class="grouphead"><h2>${esc(h.name)}</h2></div>`;
  if (canAdv) out += `<div class="seg modeseg" role="group" aria-label="How to track"><button type="button" data-mode="${id}" data-adv="0" aria-pressed="${!adv}">Daily check</button><button type="button" data-mode="${id}" data-adv="1" aria-pressed="${adv}">Track the number</button></div>`;
  if (id === 'steps') {
    out += stepperHtml(id, 'goal', p.goal, adv ? 'Daily step goal (weekly average)' : 'Daily step goal');
    if (!adv) out += stepperHtml(id, 'days', p.days, 'Days a week');
  } else if (id === 'drinking' && adv) {
    out += `<div class="field"><label for="dnow">Drinks in a typical week now</label><input type="number" inputmode="numeric" min="0" id="dnow" value="${esc(st.drinksNow)}" placeholder="e.g. 10"></div>
      ${stepperHtml('drinking', 'budget', p.budget, 'Weekly drink budget')}`;
  } else if (id === 'eating' && adv) {
    out += `<div class="field"><label for="cmax">Daily calorie maximum</label><input type="number" inputmode="numeric" id="cmax" value="${p.max}"></div>`;
  } else if (RULES[id]) {
    const list = RULES[id];
    out += `<div class="presets">${list.map(r => `<button data-for="${id}" data-rule="${esc(r)}" aria-pressed="${p.rule === r}">${esc(r)}</button>`).join('')}</div>
      <div class="field"><label for="crule-${id}">Or your own rule</label><input type="text" id="crule-${id}" data-crule="${id}" maxlength="80" value="${list.includes(p.rule) ? '' : esc(p.rule)}"></div>
      ${stepperHtml(id, 'days', p.days, 'Days a week')}`;
  } else out += stepperHtml(id, 'days', p.days, 'Days a week');
  return out + '</div>';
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
      if (id in ADVANCED) p.mode = st.adv[id] ? ADVANCED[id] : BASIC[id];
      if (id === 'drinking' && st.drinksNow !== '') s.habits.drinking.baseline = Number(st.drinksNow);
      setParams(s, id, ws, p);
    }
    s.onboarded = true;
    s.reminders.tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  });
  app.view = 'today'; app.day = todayStr();
  app.render();
}
