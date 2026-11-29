// Hero screen: the character, stat levels and skills, gear, and the boss.
import { store, setGame } from './store.js';
import { STATS, STAT_NAME, STAT_HABIT, HABIT, T as RT, cumXP } from './rules.js';
import { SKILLS, SKILLS2, SKILL_UNLOCK, skillRank, SLOTS, SLOT_NAME, canEquip, playerFrom, bossName, TUNE } from './combat.js';
import { esc, fmt, statVar, toast } from './ui.js';
import * as Stage from './voxel.js';

export function html(app) {
  const st = app.result.stats, g = store.game;
  const p = playerFrom(st, g);
  let out = `<div class="topbar"><h1>Your hero</h1></div>
  <div class="stage" id="herostage"></div>
  <div class="chips" style="justify-content:center;margin-top:10px">
    <span class="chip">Level ${st.charLevel}</span><span class="chip tnum">${p.maxHP} HP</span><span class="chip tnum">${p.atk.toFixed(0)} attack</span>${p.agi ? `<span class="chip tnum">${Math.round(p.dodge * 100)}% dodge</span>` : ""}
  </div>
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

  out += `<div class="section-title">Gear</div><div class="gear">`;
  for (const slot of SLOTS) {
    const it = g.inventory.find(i => i.id === g.equipped[slot]);
    out += `<div class="slotrow"><span class="sl">${SLOT_NAME[slot]}</span><div class="it">${it ? `${esc(it.name)}<small>+${it.pct}% ${it.stat}${canEquip(it, st) ? '' : ` · needs ${it.stat} ${it.req}`}</small>` : '<span class="faint">Empty</span>'}</div>
      ${it ? `<button class="btn" data-unequip="${slot}">Remove</button>` : ''}</div>`;
  }
  out += `</div>`;
  const bag = g.inventory.filter(i => !Object.values(g.equipped).includes(i.id));
  out += `<div class="section-title">Bag (${bag.length})</div>`;
  if (!bag.length) out += `<p class="muted small">Gear drops only when you beat a boss: one piece each time.</p>`;
  else out += `<div class="gear">${bag.slice().reverse().map(it => {
    const ok = canEquip(it, st);
    return `<div class="slotrow"><span class="sl">${SLOT_NAME[it.slot]}</span><div class="it">${esc(it.name)}<small>+${it.pct}% ${it.stat} · needs ${it.stat} ${it.req}</small></div>
      <button class="btn" data-equip="${it.id}" ${ok ? '' : 'disabled'}>${ok ? 'Equip' : 'Locked'}</button></div>`;
  }).join('')}</div>`;

  out += `<div class="section-title">Boss</div><div class="group"><h2>${esc(bossName(g.boss.loop))}</h2>
    <p class="muted small" style="margin:0">Defeated ${g.boss.kills || 0} time${g.boss.kills === 1 ? '' : 's'}. ${g.runs} run${g.runs === 1 ? '' : 's'} played.</p></div>`;
  return out;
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
  el.querySelectorAll('[data-equip]').forEach(b => b.onclick = () => {
    const g = structuredClone(store.game), it = g.inventory.find(i => i.id === b.dataset.equip);
    g.equipped[it.slot] = it.id; setGame(g); toast(`Equipped ${it.name}`);
  });
  el.querySelectorAll('[data-unequip]').forEach(b => b.onclick = () => {
    const g = structuredClone(store.game); delete g.equipped[b.dataset.unequip]; setGame(g);
  });
}
