// Hero screen: the character, stat levels and skills, gear, and the boss.
import { store, setGame } from './store.js';
import { STATS, STAT_NAME, STAT_HABIT, HABIT, T as RT, cumXP } from './rules.js';
import { SKILLS, SKILLS2, SKILL_UNLOCK, skillRank, SLOTS, SLOT_NAME, canEquip, playerFrom, bossName, TUNE } from './combat.js';
import { esc, fmt, statVar } from './ui.js';
import * as Stage from './voxel.js';

// Gear glyphs for the paper doll.
const g24 = d => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${d}</svg>`;
const GEAR_ICON = {
  head: g24('<path d="M4 13a8 8 0 0116 0v3h-3v-2h-2v5H9v-5H7v2H4z"/>'),
  body: g24('<path d="M8 3l4 2 4-2 4 3-2 4-2-1v12H8V9L6 10 4 6z"/>'),
  hands: g24('<path d="M7 21v-6L5 11c-.5-1 .8-2 1.6-1.2L8 11V4.5a1.2 1.2 0 012.4 0V10h.6V3.3a1.2 1.2 0 012.4 0V10h.6V4.3a1.2 1.2 0 012.4 0V11h.6V7a1.2 1.2 0 012.4 0v8l-2 6z"/>'),
  feet: g24('<path d="M7 3h6v9l6 3c1 .5 1.5 1.3 1.5 2.3V20H7z"/><rect x="5.5" y="20" width="16" height="1.8" rx=".9"/>'),
  weapon: g24('<path d="M12 1.5l1.6 2.2v11.3h-3.2V3.7z"/><path d="M7 15h10v2H7z"/><rect x="11" y="17" width="2" height="4"/><circle cx="12" cy="22" r="1.3"/>'),
  bag: g24('<path d="M9 4h6l-1.5 3h-3zM6 9c1-1.5 3-2 6-2s5 .5 6 2c1.5 2.5 2 6 1.5 9-.3 2-1.8 3-3.5 3H8c-1.7 0-3.2-1-3.5-3C4 15 4.5 11.5 6 9z"/>'),
  none: g24('<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6.5 17.5l11-11" stroke="currentColor" stroke-width="2"/>'),
};
const worn = (g, slot) => g.inventory.find(i => i.id === g.equipped[slot]);
const bagOf = g => g.inventory.filter(i => !Object.values(g.equipped).includes(i.id));

function socket(slot, g) {
  const it = worn(g, slot);
  return `<button class="sock ${it ? 'full' : 'empty'}" data-slot="${slot}" style="--sc:var(--${it?.stat || 'STR'})" aria-label="${SLOT_NAME[slot]}: ${it ? esc(it.name) : 'empty'}">
    <span class="si">${GEAR_ICON[slot]}</span><small class="tnum">${it ? `+${it.pct}% ${it.stat}` : SLOT_NAME[slot]}</small></button>`;
}

export function html(app) {
  const st = app.result.stats, g = store.game;
  const p = playerFrom(st, g), bag = bagOf(g);
  let out = `<div class="topbar"><h1>Your hero</h1></div>
  <section class="doll">
    <div class="col">${socket('head', g)}${socket('body', g)}${socket('hands', g)}</div>
    <div class="stage" id="herostage"></div>
    <div class="col">${socket('weapon', g)}${socket('feet', g)}
      <button class="sock bag" data-slot="bag" aria-label="Bag: ${bag.length} items"><span class="si">${GEAR_ICON.bag}</span><small>Bag ${bag.length}</small></button></div>
  </section>
  <div class="chips" style="justify-content:center;margin-top:12px">
    <span class="chip">Level ${st.charLevel}</span><span class="chip tnum">${p.maxHP} HP</span><span class="chip tnum">${p.atk.toFixed(0)} attack</span>${p.agi ? `<span class="chip tnum">${Math.round(p.dodge * 100)}% dodge</span>` : ""}
  </div>
  <div class="section-title">Stats</div>
  <div class="statlist">`;
  for (const s of STATS) {
    const x = st[s], sk = SKILLS[s], rank = x.tracked ? skillRank(x.level) : 0;
    const skillTxt = !x.tracked ? `Not tracked. Track ${HABIT[STAT_HABIT[s]].name.toLowerCase()} to grow it.`
      : rank ? `${sk.name} rank ${rank}: ${sk.desc}` : `${sk.name} unlocks at level ${SKILL_UNLOCK}.`;
    out += `<div class="statline ${x.tracked ? '' : 'off'}" style="${statVar(s)}" data-tree="${s}" role="button" tabindex="0" aria-label="${STAT_NAME[s]} growth tree">
      <span class="statchip" style="text-align:center">${s}</span>
      <div><div class="nm">${STAT_NAME[s]} <span class="faint small tnum">${x.tracked && x.need ? `${fmt(x.into)} / ${fmt(x.need)} XP` : ''}</span></div>
        <div class="xpbar"><i style="width:${x.tracked ? Math.round(x.frac * 100) : 0}%"></i></div>
        <div class="small muted" style="margin-top:4px">${esc(skillTxt)}</div></div>
      <span class="lv tnum">${x.level}<small>›</small></span></div>`;
  }
  out += `</div><p class="small faint">Tap a stat to see what every level gives. Character level is the average of the stats you track. Numbers are first guesses to tune while testing.</p>`;
  out += `<div class="section-title">Boss</div><div class="group"><h2>${esc(bossName(g.boss.loop))}</h2>
    <p class="muted small" style="margin:0">Defeated ${g.boss.kills || 0} time${g.boss.kills === 1 ? '' : 's'}. ${g.runs} run${g.runs === 1 ? '' : 's'} played.</p></div>`;
  return out;
}

// ---- gear picker: slides up from the bottom so the hero above stays in view and redraws on every swap ----
let pickSlot = null, pickEl = null;
function pickerHtml(app, slot) {
  const g = store.game, st = app.result.stats;
  const row = (it, wornNow) => {
    const ok = canEquip(it, st);
    return `<div class="gpick ${wornNow ? 'on' : ''}" style="--sc:var(--${it.stat})"><span class="si">${GEAR_ICON[it.slot]}</span>
      <div><b>${esc(it.name)}</b><small>+${it.pct}% ${STAT_NAME[it.stat]}${ok ? '' : ` · needs ${it.stat} ${it.req}`}${slot === 'bag' ? ` · ${SLOT_NAME[it.slot]}` : ''}</small></div>
      ${wornNow ? '<span class="tag">Worn</span>' : `<button class="btn ${ok ? 'primary' : ''}" data-wear="${it.id}" ${ok ? '' : 'disabled'}>${ok ? 'Wear' : 'Locked'}</button>`}</div>`;
  };
  let rows = '';
  if (slot === 'bag') {
    const bag = bagOf(g);
    rows = bag.length ? bag.slice().reverse().map(it => row(it, false)).join('') : `<p class="muted small" style="margin:4px 0">Gear drops only when you beat a boss: one piece each time.</p>`;
  } else {
    const cur = worn(g, slot), others = bagOf(g).filter(i => i.slot === slot);
    rows = (cur ? row(cur, true) : '') + others.slice().reverse().map(it => row(it, false)).join('');
    if (cur) rows += `<div class="gpick none"><span class="si">${GEAR_ICON.none}</span><div><b>Nothing</b><small>Take it off</small></div><button class="btn" data-off="${slot}">Remove</button></div>`;
    if (!cur && !others.length) rows = `<p class="muted small" style="margin:4px 0">No ${SLOT_NAME[slot].toLowerCase()} gear yet. Gear drops only when you beat a boss.</p>`;
  }
  return `<div class="gsheet" role="dialog" aria-label="${slot === 'bag' ? 'Bag' : SLOT_NAME[slot]}">
    <div class="gsheet-head"><span class="si">${GEAR_ICON[slot]}</span><h2>${slot === 'bag' ? 'Bag' : SLOT_NAME[slot]}</h2><button class="iconbtn" data-pclose aria-label="Close">✕</button></div>
    <div class="gsheet-list">${rows}</div></div>`;
}
export function closePicker() { pickEl?.remove(); pickEl = null; pickSlot = null; document.querySelectorAll('.sock.sel').forEach(b => b.classList.remove('sel')); }
function openPicker(app, slot) {
  pickEl?.remove();
  pickSlot = slot; pickEl = document.createElement('div'); pickEl.className = 'gsheet-wrap'; pickEl.innerHTML = pickerHtml(app, slot);
  document.body.append(pickEl);
  document.querySelectorAll('.sock').forEach(b => b.classList.toggle('sel', b.dataset.slot === slot));
  pickEl.querySelector('[data-pclose]').onclick = closePicker;
  pickEl.querySelectorAll('[data-wear]').forEach(b => b.onclick = () => {
    const g = structuredClone(store.game), it = g.inventory.find(i => i.id === b.dataset.wear);
    g.equipped[it.slot] = it.id; setGame(g); // re-renders the screen: the hero redraws with the new piece
  });
  pickEl.querySelectorAll('[data-off]').forEach(b => b.onclick = () => {
    const g = structuredClone(store.game); delete g.equipped[b.dataset.off]; setGame(g);
  });
}

// ---- growth tree ----
const pw = L => Math.pow(1 + TUNE.perLevel, L - 1);
const EFFECT = {
  STR: { what: 'Basic attack damage', val: L => `${(7 * pw(L)).toFixed(1)} attack` },
  AGI: { what: 'Dodge chance, and you act before enemies', val: L => `${Math.min(35, 4 * pw(L)).toFixed(1)}% dodge` },
  INT: { what: 'Firebolt damage (and your basic attack if you don\'t track Strength)', val: L => `${(10 * pw(L)).toFixed(1)} Firebolt` },
  SPI: { what: 'Health back every turn, +1 energy every third turn, and Mend healing', val: L => `+${Math.max(1, Math.round(2 * pw(L)))} HP a turn` },
  STA: { what: 'Maximum health', val: L => `${Math.round(60 * pw(L))} HP` },
};
function milestones(s, L) {
  const a = SKILLS[s], b = SKILLS2[s], m = [];
  if (L === SKILL_UNLOCK) m.push(`Unlocks ${a.name}: ${a.desc}`);
  if (L === 10) m.push(`${a.name} rank 2 (+20%)`);
  if (L === 15) m.push(`Unlocks ${b.name}: ${b.desc} (coming later)`);
  if (L === 22) m.push(`${a.name} rank 3 (+20%) · ${b.name} rank 2 (coming later)`);
  if (L === 30) m.push(`${b.name} rank 3 (coming later) · max level`);
  return m;
}
function treeHtml(app, s) {
  const x = app.result.stats[s], E = EFFECT[s];
  let rows = '';
  for (let L = 1; L <= RT.levelCap; L++) {
    const cur = x.tracked && L === x.level, done = x.tracked && L < x.level;
    const ms = milestones(s, L), later = L >= 15 && ms.length && ms.every(t => t.includes('coming later'));
    rows += `<li class="${cur ? 'cur' : done ? 'done' : ''} ${ms.length ? 'ms' : ''} ${later ? 'later' : ''}">
      <span class="tl tnum">${L}</span><div><b class="tnum">${E.val(L)}</b>${ms.map(t => `<span class="mst">${esc(t)}</span>`).join('')}
      ${cur && x.need ? `<div class="xpbar"><i style="width:${Math.round(x.frac * 100)}%"></i></div><small class="tnum">${fmt(x.into)} / ${fmt(x.need)} XP to level ${L + 1}</small>` : ''}</div>
      <span class="tx tnum">${L === 1 ? 'start' : `${fmt(cumXP(L))} XP`}</span></li>`;
  }
  return `<div class="sheet-bg" data-close></div><section class="sheet" role="dialog" aria-label="${STAT_NAME[s]} growth tree" style="${statVar(s)}">
    <div class="sheet-head"><span class="statchip">${s}</span><h2>${STAT_NAME[s]}</h2><button class="iconbtn" data-close aria-label="Close">✕</button></div>
    <p class="muted small" style="margin:0 0 4px">${esc(E.what)}. Every level is +${Math.round(TUNE.perLevel * 100)}%. Grows from ${esc(HABIT[STAT_HABIT[s]].name.toLowerCase())}: 60 XP a level.</p>
    ${x.tracked ? '' : `<p class="small" style="color:var(--warn);margin:0 0 4px">Not tracked, so it stays at level 1. Track ${esc(HABIT[STAT_HABIT[s]].name.toLowerCase())} in Settings to grow it.</p>`}
    <ol class="tree">${rows}</ol></section>`;
}
function openTree(app, s) {
  const box = document.createElement('div'); box.className = 'sheet-wrap'; box.innerHTML = treeHtml(app, s);
  document.body.append(box); document.body.style.overflow = 'hidden';
  const close = () => { box.remove(); document.body.style.overflow = ''; };
  box.querySelectorAll('[data-close]').forEach(b => b.onclick = close);
  box.querySelector('.cur')?.scrollIntoView({ block: 'center' });
}

export function bind(app, el) {
  el.querySelectorAll('[data-tree]').forEach(b => { b.onclick = () => openTree(app, b.dataset.tree); b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openTree(app, b.dataset.tree); } }; });
  if (Stage.mount(el.querySelector('#herostage'), 'hero')) Stage.setHero(app.look(), app.gear());
  else el.querySelector('#herostage').innerHTML = '<p class="muted" style="padding:16px">3D view unavailable on this device.</p>';
  el.querySelectorAll('[data-slot]').forEach(b => b.onclick = () => (pickSlot === b.dataset.slot ? closePicker() : openPicker(app, b.dataset.slot)));
  if (pickSlot && pickEl) openPicker(app, pickSlot); // keep the picker open (and current) across re-renders

}
