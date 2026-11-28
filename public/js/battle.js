// The run screen: voxel diorama on top, actions below. Trash packs, then Gristle.
import { store, setGame } from './store.js';
import { startRun, act, advance, applyRun, availableActions, alive, intentOf, playerFirst, bossName } from './combat.js';
import { esc, icon } from './ui.js';
import * as Stage from './voxel.js';

let B = null; // { app, run, target, busy, applied, raf }

export function open(app, opts = {}) {
  const r = app.result;
  const ctx = { stats: r.stats, game: store.game, units: r.units, expected: r.expected, tutorial: !!opts.tutorial };
  const run = startRun(ctx);
  B = { app, run, target: 0, busy: false, applied: false, msg: '' };
  app.battle = B;
  const root = document.getElementById('app');
  root.innerHTML = `<div class="battle" id="battle">
    <div class="stage" id="bstage"><div class="etags" id="etags"></div><div class="etags-row" id="etagrow"></div>
      <div class="bhud"><div class="where" id="where"></div><button class="iconbtn" id="bclose" aria-label="Leave the run">${icon('close')}</button></div>
    </div>
    <div class="bpanel"><div class="bpanel-inner" id="bpanel"></div></div></div>`;
  document.body.style.overflow = 'hidden';
  if (Stage.mount(root.querySelector('#bstage'), 'battle')) { Stage.setHero(app.look(), app.gear()); }
  showEnemies();
  root.querySelector('#bclose').onclick = close;
  B.msg = run.tutorial ? 'Pick an action. Attack is free. Each enemy shows its next move above it.' : `Pack 1 of ${run.packs.length}. Gristle waits at the end.`;
  draw();
  loop();
}

function close() {
  if (!B) return;
  cancelAnimationFrame(B.raf);
  const app = B.app;
  if (!B.applied && B.run.tutorial && B.run.over) apply();
  B = null; app.battle = null;
  document.body.style.overflow = '';
  Stage.unmount();
  app.render();
}

function apply() {
  if (B.applied) return;
  B.applied = true;
  setGame(applyRun(store.game, B.run, B.app.result.units));
}

function showEnemies() {
  Stage.setEnemies(B.run.enemies.map(e => ({ kind: e.kind, loop: e.loop || 0 })));
  B.target = 0;
}

function loop() {
  if (!B) return;
  B.raf = requestAnimationFrame(loop);
}

function tagsHtml() {
  const run = B.run;
  const order = run.enemies.map((e, i) => ({ i, x: Stage.project(i)?.x ?? i })).sort((a, b) => a.x - b.x).map(o => o.i);
  return order.map(i => {
    const e = run.enemies[i];
    if (e.hp <= 0) return '';
    const it = intentOf(e, run.player);
    const cap = e.boss && run.capHP != null ? `<span class="cap" style="left:${(run.capHP / e.maxHP * 100).toFixed(1)}%" title="His guard closes here today"></span>` : '';
    const intent = it.prep || it.buff ? `${esc(it.label)}${it.note ? ` (${esc(it.note)})` : ''}` : `${esc(it.label)} ~${it.dmg}`;
    const sel = alive(run).length > 1 && B.target === i;
    return `<div class="etag ${sel ? 'sel' : ''}" data-e="${i}" role="button" tabindex="0" aria-label="Target ${esc(e.name)}"><b>${esc(e.name)}</b>
      <div class="hpb"><i style="width:${(e.hp / e.maxHP * 100).toFixed(1)}%"></i>${cap}</div>
      <span class="tnum">${e.hp} / ${e.maxHP}</span> · <span class="intent ${it.big ? 'big' : ''}">${intent}</span></div>`;
  }).join('');
}

function draw() {
  if (!B) return;
  const run = B.run, p = run.player;
  const where = document.getElementById('where');
  where.innerHTML = run.tutorial ? 'Tutorial fight<small>Learn the basics</small>'
    : run.phase === 'boss' ? `${esc(bossName(run.ctx.game.boss.loop))}<small>Boss</small>`
    : `Pack ${run.packIndex + 1} of ${run.packs.length}<small>${esc(bossName(run.ctx.game.boss.loop))} waits at the end</small>`;
  const box = document.getElementById('etagrow');
  box.innerHTML = tagsHtml();
  box.querySelectorAll('[data-e]').forEach(t => t.onclick = () => { B.target = Number(t.dataset.e); draw(); });
  run.enemies.forEach((e, i) => { if (e.hp > 0) Stage.setIntent(i, !!intentOf(e, p).big); });

  const bars = `<div class="pbars"><div class="pbar"><i style="width:${(p.hp / p.maxHP * 100).toFixed(1)}%"></i></div><span class="tnum">${p.hp} / ${p.maxHP} HP</span>
    <div class="pbar en">${Array.from({ length: p.maxEn }, (_, i) => `<span class="${i < p.en ? 'on' : ''}"></span>`).join('')}</div><span class="tnum">${p.en} energy</span></div>`;
  const panel = document.getElementById('bpanel');
  if (run.over) { panel.innerHTML = bars + resultHtml(); bindResult(panel); return; }
  if (run.phase === 'between') {
    const nextBoss = run.packIndex + 1 >= run.packs.length;
    panel.innerHTML = bars + `<div class="blog">${esc(B.msg)}</div>${lootHtml(run.loot.slice(-1), true)}
      <button class="btn primary big wide" id="advance">${nextBoss ? `Face ${esc(bossName(run.ctx.game.boss.loop))}` : `On to pack ${run.packIndex + 2}`}</button>`;
    panel.querySelector('#advance').onclick = onAdvance;
    return;
  }
  const tip = run.tutorial ? tutorialTip(run) : '';
  const first = playerFirst(run) ? 'You act first this round.' : 'Enemies act first this round.';
  panel.innerHTML = bars + (tip ? `<div class="tip">${esc(tip)}</div>` : '') + `<div class="blog">${esc(B.msg || first)}</div>
    <div class="actions">${availableActions(run).map(a => `<button data-act="${a.id}" class="${a.id}" ${a.ok && !B.busy ? '' : 'disabled'}>
      <b>${esc(a.name)}</b><small>${a.ok ? (a.cost ? `${a.cost} energy` : a.id === 'attack' ? 'Free' : a.id === 'guard' ? 'Half damage, +2 energy' : 'Free') : esc(a.why || '')}</small></button>`).join('')}</div>`;
  panel.querySelectorAll('[data-act]').forEach(b => b.onclick = () => onAct(b.dataset.act));
}

function tutorialTip(run) {
  const e = alive(run)[0]; if (!e) return '';
  const it = intentOf(e, run.player);
  if (it.big) return 'Big hit coming! Guard to take half damage. Guarding also gives you energy for skills.';
  if (it.prep) return 'It is winding up. Next round it charges. Attack now, then Guard.';
  if (run.player.skills.length) return 'Skills cost energy. Yours come from the habits you track.';
  return 'Attack is free. Skills unlock when a tracked stat reaches level 3.';
}

function floater(text, cls, where) {
  const box = document.getElementById('etags'); if (!box) return;
  const p = Stage.project(where) || { x: box.clientWidth / 2, y: box.clientHeight / 3 };
  const f = document.createElement('div'); f.className = `floater ${cls}`; f.textContent = text;
  f.style.left = p.x + 'px'; f.style.top = p.y + 'px';
  box.append(f); setTimeout(() => f.remove(), 1000);
}

const wait = ms => new Promise(r => setTimeout(r, ms));

async function onAct(id) {
  if (!B || B.busy) return;
  B.busy = true;
  const run = B.run;
  const ev = act(run, id, B.target);
  draw();
  const msgs = [];
  for (const e of ev) {
    if (!B) return;
    switch (e.t) {
      case 'hit': await Stage.heroAttack(e.target, e.kind); floater(String(e.dmg), 'dmg', e.target); await Stage.enemyHurt(e.target, e.killed);
        if (e.killed) msgs.push('Enemy down.'); break;
      case 'heal': Stage.heroHeal(); floater(`+${e.amount}`, 'heal', 'hero'); await wait(450); break;
      case 'guard': Stage.setGuard(true); floater('Guard', 'note', 'hero'); await wait(300); break;
      case 'buff': Stage.setGuard(true); floater('Quick Step', 'note', 'hero'); await wait(200); break;
      case 'enemyHit': await Stage.enemyAttack(e.who); Stage.heroHurt(); floater(`-${e.dmg}`, 'hurt', 'hero'); if (e.guarded) msgs.push(`${e.label}: guarded, took ${e.dmg}.`); else if (e.big) msgs.push(`${e.label} hit hard: ${e.dmg}.`); await wait(150); break;
      case 'enemyPrep': await Stage.enemyRoar(e.who); floater(e.label, 'note', e.who); break;
      case 'enemyBuff': await Stage.enemyRoar(e.who); floater(e.label, 'note', e.who); msgs.push('Gristle bellows. His hits get stronger.'); break;
      case 'dodge': Stage.enemyAttack(e.who); await Stage.heroDodge(); floater('Dodged', 'note', 'hero'); break;
      case 'dead': await Stage.heroFall(); break;
      case 'bossDown': await wait(500); break;
      case 'bossRetreat': await Stage.bossRetreat(); break;
      case 'packClear': msgs.push(run.tutorial ? 'You won your first fight!' : 'Pack cleared.'); break;
      case 'loot': msgs.push(`Found ${e.item.name}.`); break;
    }
  }
  Stage.setGuard(false);
  if (!B) return;
  B.msg = msgs.join(' ');
  B.busy = false;
  if (run.over && !run.tutorial) apply();
  if (run.over && run.tutorial) apply();
  draw();
}

function onAdvance() {
  const r = advance(B.run);
  if (r === 'pack' || r === 'boss') {
    showEnemies();
    B.msg = r === 'boss' ? (B.run.capHP != null ? 'Your habits opened part of his guard. Hit him as far as it goes.' : 'His guard is fully open. Finish him!') : '';
  }
  if (B.run.over) apply();
  draw();
}

function lootHtml(items, compact) {
  if (!items.length) return '';
  return items.map(it => `<div class="lootcard"><b>${esc(it.name)}</b><small>${esc(it.slot)} · +${it.pct}% ${it.stat} · needs ${it.stat} ${it.req}</small></div>`).join(compact ? '' : ' ');
}

function resultHtml() {
  const run = B.run, name = bossName(run.ctx.game.boss.loop);
  const loot = lootHtml(run.loot);
  const again = '<div class="rowbtns" style="justify-content:center"><button class="btn primary big" id="again">Start another run</button><button class="btn big" id="done">Done</button></div>';
  switch (run.result) {
    case 'tutorial': return `<div class="result"><h2>First win!</h2><p>That's the loop: log real habits, grow stats, come back and fight. Gristle the Boar King is waiting.</p><button class="btn primary big wide" id="done">Back to today</button></div>`;
    case 'dead': return `<div class="result"><h2>You fell</h2><p>No harm done. Runs restart, and any damage you did to ${esc(name)} is kept.</p>${again}</div>`;
    case 'bossKilled': return `<div class="result"><h2>${esc(name)} is beaten!</h2><p>He'll be back stronger as ${esc(bossName(run.ctx.game.boss.loop + 1))}.</p>${loot}${again}</div>`;
    case 'bossRetreat': return `<div class="result"><h2>${esc(name)} retreats</h2><p>You pushed him to ${Math.round(run.bossFrac * 100)}%. His guard is closed for now. Log more habits to open it further.</p>${loot}${again}</div>`;
    case 'noBoss': return `<div class="result"><h2>Packs cleared</h2><p>${esc(name)}'s guard is closed. Log habits to open it, then come back.</p>${loot}${again}</div>`;
  }
  return again;
}

function bindResult(panel) {
  panel.querySelector('#done')?.addEventListener('click', close);
  panel.querySelector('#again')?.addEventListener('click', () => { const app = B.app; close(); app.recompute(); open(app, {}); });
}
