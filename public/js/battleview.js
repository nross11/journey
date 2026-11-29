// The Battle tab: the boss, your estimated odds against him today, and the run button.
import { store } from './store.js';
import { bossName, winRate, powerLevel } from './combat.js';
import { STATS } from './rules.js';
import { shortDate } from './dates.js';
import { esc } from './ui.js';
import * as Stage from './voxel.js';

export function html(app) {
  const g = store.game;
  let out = `<div class="topbar"><h1>Battle</h1></div>
    <div class="stage preview" id="bview"></div>`;
  if (!g.tutorialDone) {
    return out + `<section class="runcard"><h2>Your first fight</h2>
      <p class="muted small">A quick tutorial fight against a lone boarling to learn the basics: attack, guard and skills.</p>
      <button class="btn primary big wide" data-run="tutorial">Play the tutorial fight</button></section>`;
  }
  const odds = g.boss.s ? oddsNow(app) : null;
  const pct = odds == null ? null : Math.round(odds * 100);
  const word = pct == null ? '' : pct >= 60 ? 'Good odds' : pct >= 35 ? 'A fair chance' : pct >= 10 ? 'Long odds' : 'Not yet';
  out += `<section class="runcard">
    <h2>${esc(bossName(g.boss.loop))}</h2>
    ${pct == null ? '' : `<div class="boss"><span>Your odds today</span><span><b class="tnum">${pct < 5 ? "under 5%" : `about ${pct}%`}</b> · ${word}</span></div>
    <div class="bossbar" aria-hidden="true"><div class="odds" style="width:${Math.max(2, pct)}%"></div></div>`}
    <p class="muted small" style="margin:-4px 0 12px">He's set to be beatable after one full on-track week of your habits${g.boss.setDay ? ` (set ${esc(shortDate(g.boss.setDay))})` : ''}. He's back to full health every run, so the way to beat him is to get stronger.</p>
    <button class="btn primary big wide" data-run="run">Start a run</button>
    <p class="small faint" style="margin:10px 0 0">A run is 1 to 3 boar packs, then ${esc(bossName(g.boss.loop))}. Gear only drops when you beat him. Odds are an estimate from simulated fights.</p>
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
