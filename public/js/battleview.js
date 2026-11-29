// The Battle tab: a look at the boss, how far your habits have opened his guard, and the run button.
import { store } from './store.js';
import { bossName, bossAllowance } from './combat.js';
import { todayStr } from './dates.js';
import { esc } from './ui.js';
import * as Stage from './voxel.js';

export function html(app) {
  const g = store.game, r = app.result;
  let out = `<div class="topbar"><h1>Battle</h1></div>
    <div class="stage preview" id="bview"></div>`;
  if (!g.tutorialDone) {
    return out + `<section class="runcard"><h2>Your first fight</h2>
      <p class="muted small">A quick tutorial fight against a lone boarling to learn the basics: attack, guard and skills.</p>
      <button class="btn primary big wide" data-run="tutorial">Play the tutorial fight</button></section>`;
  }
  const ctx = { game: g, units: r.units, expected: r.expected };
  const allowed = bossAllowance(ctx);
  const dmg = g.boss.dmg;
  const todayUnits = r.dayUnits[todayStr()] || 0;
  const todayPct = Math.round(Math.min(1, todayUnits / r.expected) * 100);
  const openW = Math.max(0, allowed - dmg);
  out += `<section class="runcard">
    <h2>${esc(bossName(g.boss.loop))}</h2>
    <div class="boss"><span>${Math.round(dmg * 100)}% beaten</span><span>${openW > 0.005 ? `${Math.round(openW * 100)}% open to attack` : 'Log habits to open his guard'}</span></div>
    <div class="bossbar" aria-hidden="true"><div class="hp" style="left:${(dmg * 100).toFixed(1)}%;right:0"></div><div class="open" style="left:${(dmg * 100).toFixed(1)}%;width:${(openW * 100).toFixed(1)}%"></div></div>
    <p class="muted small" style="margin:-4px 0 12px">Your real habits break his guard. ${todayPct ? `Today's logs opened ${todayPct}%.` : 'Each log today opens more.'}</p>
    <button class="btn primary big wide" data-run="run">Start a run</button>
    <p class="small faint" style="margin:10px 0 0">A run is 1 to 3 boar packs, then ${esc(bossName(g.boss.loop))}. Die and you start over, but damage to him is kept.</p>
  </section>`;
  return out;
}

export function bind(app, el) {
  const host = el.querySelector('#bview');
  if (Stage.mount(host, 'battle')) {
    Stage.setHero(app.look(), app.gear());
    Stage.setEnemies(store.game.tutorialDone ? [{ kind: 'gristle', loop: store.game.boss.loop }] : [{ kind: 'boarling', loop: 0 }]);
  } else host.remove();
  el.querySelectorAll('[data-run]').forEach(b => b.onclick = () => app.startBattle({ tutorial: b.dataset.run === 'tutorial' }));
}
