// Hero screen: the character, stat levels and skills, gear, and the boss.
import { store, setGame } from './store.js';
import { STATS, STAT_NAME, STAT_HABIT, HABIT } from './rules.js';
import { SKILLS, SKILL_UNLOCK, skillRank, SLOTS, SLOT_NAME, canEquip, playerFrom, bossName } from './combat.js';
import { esc, fmt, statVar, toast } from './ui.js';
import * as Stage from './voxel.js';

export function html(app) {
  const st = app.result.stats, g = store.game;
  const p = playerFrom(st, g);
  let out = `<div class="topbar"><h1>Your hero</h1></div>
  <div class="stage" id="herostage"></div>
  <div class="chips" style="justify-content:center;margin-top:10px">
    <span class="chip">Level ${st.charLevel}</span><span class="chip tnum">${p.maxHP} HP</span><span class="chip tnum">${p.atk.toFixed(0)} attack</span><span class="chip tnum">${Math.round(p.dodge * 100)}% dodge</span>
  </div>
  <div class="statlist">`;
  for (const s of STATS) {
    const x = st[s], sk = SKILLS[s], rank = x.tracked ? skillRank(x.level) : 0;
    const skillTxt = !x.tracked ? `Not tracked. Track ${HABIT[STAT_HABIT[s]].name.toLowerCase()} to grow it.`
      : rank ? `${sk.name} rank ${rank}: ${sk.desc}` : `${sk.name} unlocks at level ${SKILL_UNLOCK}.`;
    out += `<div class="statline ${x.tracked ? '' : 'off'}" style="${statVar(s)}">
      <span class="statchip" style="text-align:center">${s}</span>
      <div><div class="nm">${STAT_NAME[s]} <span class="faint small tnum">${x.tracked && x.need ? `${fmt(x.into)} / ${fmt(x.need)} XP` : ''}</span></div>
        <div class="xpbar"><i style="width:${x.tracked ? Math.round(x.frac * 100) : 0}%"></i></div>
        <div class="small muted" style="margin-top:4px">${esc(skillTxt)}</div></div>
      <span class="lv tnum">${x.level}</span></div>`;
  }
  out += `</div><p class="small faint">Character level is the average of the stats you track. Every number here is a first guess we'll tune while testing.</p>`;

  out += `<div class="section-title">Gear</div><div class="gear">`;
  for (const slot of SLOTS) {
    const it = g.inventory.find(i => i.id === g.equipped[slot]);
    out += `<div class="slotrow"><span class="sl">${SLOT_NAME[slot]}</span><div class="it">${it ? `${esc(it.name)}<small>+${it.pct}% ${it.stat}${canEquip(it, st) ? '' : ` · needs ${it.stat} ${it.req}`}</small>` : '<span class="faint">Empty</span>'}</div>
      ${it ? `<button class="btn" data-unequip="${slot}">Remove</button>` : ''}</div>`;
  }
  out += `</div>`;
  const bag = g.inventory.filter(i => !Object.values(g.equipped).includes(i.id));
  out += `<div class="section-title">Bag (${bag.length})</div>`;
  if (!bag.length) out += `<p class="muted small">Gear drops from runs. Bosses always drop something.</p>`;
  else out += `<div class="gear">${bag.slice().reverse().map(it => {
    const ok = canEquip(it, st);
    return `<div class="slotrow"><span class="sl">${SLOT_NAME[it.slot]}</span><div class="it">${esc(it.name)}<small>+${it.pct}% ${it.stat} · needs ${it.stat} ${it.req}</small></div>
      <button class="btn" data-equip="${it.id}" ${ok ? '' : 'disabled'}>${ok ? 'Equip' : 'Locked'}</button></div>`;
  }).join('')}</div>`;

  out += `<div class="section-title">Boss</div><div class="group"><h2>${esc(bossName(g.boss.loop))}</h2>
    <p class="muted small" style="margin:0">${Math.round(g.boss.dmg * 100)}% beaten. Defeated ${g.boss.kills || 0} time${g.boss.kills === 1 ? '' : 's'}. ${g.runs} run${g.runs === 1 ? '' : 's'} played.</p></div>`;
  return out;
}

export function bind(app, el) {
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
