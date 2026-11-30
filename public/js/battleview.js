// The Battle tab: the boss, your estimated odds against him today, and the run button.
import { store } from './store.js';
import { bossName, winRate, powerLevel } from './combat.js';
import { STATS } from './rules.js';
import { esc } from './ui.js';
import * as Stage from './voxel.js';

export function html(app) {
  const g = store.game;
  let out = `<div class="topbar"><h1>Battle</h1></div>
    <div class="stage preview" id="bview"></div>`;
  if (!g.tutorialDone) {
    return out + `<section class="runcard"><h2>Your first fight</h2>
      <button class="btn primary big wide" data-run="tutorial">Play the tutorial fight</button></section>`;
  }
  const odds = g.boss.s ? oddsNow(app) : null;
  const pct = odds == null ? null : Math.round(odds * 100);
  const word = pct == null ? '' : pct >= 60 ? 'Good odds' : pct >= 35 ? 'A fair chance' : pct >= 10 ? 'Long odds' : 'Not yet';
  out += `<section class="runcard">
    <h2>${esc(bossName(g.boss.loop))}</h2>
    ${pct == null ? '' : `<div class="oddsplate"><span>Your odds</span><b>${word}</b></div>
    <div class="gauge" aria-hidden="true"><div class="well"><i style="width:${Math.max(2, pct)}%"></i></div><div class="ticks">${'<u></u>'.repeat(6)}</div></div>
    <p class="oddshint">Complete quests to improve your chances.</p>`}
    <button class="btn primary big wide" data-run="run">Start a run</button>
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

// Estimated win chance with today's stats (simulated runs), cached until stats, gear or the boss change.
let cache = { key: '', v: 0 };
function oddsNow(app) {
  const g = store.game, st = app.result.stats;
  const key = JSON.stringify([STATS.map(s => powerLevel(st[s]).toFixed(3)), g.boss.s, g.equipped]);
  if (cache.key !== key) cache = { key, v: winRate(st, g, g.boss.s, 200, 999) };
  return cache.v;
}
