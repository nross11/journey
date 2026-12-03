// The Battle tab: the boss, your estimated odds against him today, and the run button.
import { store } from './store.js';
import { bossName, winRate, powerLevel, MINI, MINI_DAYS, miniOpen } from './combat.js';
import { todayStr, weekStart, diffDays } from './dates.js';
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
  const t = todayStr(), ws = weekStart(t), dayIdx = diffDays(t, ws);
  // The midweek mini boss: open Thursday to Sunday until beaten; earlier in the week it shows as coming.
  if (g.mini?.week === ws && g.mini.s) {
    if (miniOpen(g, ws, dayIdx)) out += card(MINI.name, 'Mini boss', odds(app, g.mini.s, true), `<button class="btn primary big wide" data-run="mini">Fight</button>`, 'mini');
    else if (!g.mini.beaten && dayIdx < MINI_DAYS[0]) out += `<section class="runcard mini later"><h2>${esc(MINI.name)}</h2><div class="oddsplate"><span>Mini boss</span><b>Thursday</b></div></section>`;
    else if (g.mini.beaten) out += `<section class="runcard mini later"><h2>${esc(MINI.name)}</h2><div class="oddsplate"><span>Mini boss</span><b>Beaten</b></div></section>`;
  }
  out += card(bossName(g.boss.loop), '', g.boss.s ? odds(app, g.boss.s, false) : null, `<button class="btn primary big wide" data-run="run">Start a run</button>`);
  return out;
}

function card(name, tag, p, btn, cls = '') {
  const pct = p == null ? null : Math.round(p * 100);
  const word = pct == null ? '' : pct >= 60 ? 'Good odds' : pct >= 35 ? 'A fair chance' : pct >= 10 ? 'Long odds' : 'Not yet';
  return `<section class="runcard ${cls}">
    <h2>${esc(name)}</h2>
    ${pct == null ? '' : `<div class="oddsplate"><span>${tag ? `${esc(tag)} · ` : ''}Your odds</span><b>${word}</b></div>
    <div class="gauge" aria-hidden="true"><div class="well"><i style="width:${Math.max(2, pct)}%"></i></div><div class="ticks">${'<u></u>'.repeat(6)}</div></div>
    <p class="oddshint">Complete quests to improve your chances.</p>`}
    ${btn}
  </section>`;
}

export function bind(app, el) {
  const host = el.querySelector('#bview');
  if (Stage.mount(host, 'battle')) {
    Stage.setHero(app.look(), app.gear());
    const g = store.game, t = todayStr(), ws = weekStart(t);
    const kind = !g.tutorialDone ? 'brute' : miniOpen(g, ws, diffDays(t, ws)) ? 'brute' : 'gristle';
    Stage.setEnemies([{ kind, loop: g.boss.loop }]);
  } else host.remove();
  el.querySelectorAll('[data-run]').forEach(b => b.onclick = () => app.startBattle({ tutorial: b.dataset.run === 'tutorial', mini: b.dataset.run === 'mini' }));
}

// Estimated win chance with today's stats (simulated runs), cached until stats, gear or the boss change.
const cache = {};
function odds(app, sc, mini) {
  const g = store.game, st = app.result.stats, k = mini ? 'mini' : 'boss';
  const key = JSON.stringify([STATS.map(s => powerLevel(st[s]).toFixed(3)), sc, g.equipped]);
  if (cache[k]?.key !== key) cache[k] = { key, v: winRate(st, g, sc, 200, 999, mini) };
  return cache[k].v;
}
