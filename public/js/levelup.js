// Level-up celebration, shown in the character frame so the hero is in view. Remembers the levels this
// device last celebrated, so level-ups that happened while the app was closed (e.g. the end-of-week bonus)
// still get their moment the next time you open Quests.
import { STAT_NAME } from './rules.js';
import { SKILLS, RANK_LEVELS, skillRank } from './combat.js';
import { esc } from './ui.js';
import * as Stage from './voxel.js';

const STATS = ['STR', 'AGI', 'INT', 'SPI', 'STA'];
const SHOW_MS = 4200;
const key = uid => `journey:levelsSeen:${uid}`;
const read = uid => { try { return JSON.parse(localStorage.getItem(key(uid))) || null; } catch { return null; } };
const write = (uid, v) => { try { localStorage.setItem(key(uid), JSON.stringify(v)); } catch { /* private mode: no memory */ } };

export function checkLevelUps(app, uid) {
  const frame = document.getElementById('herostrip');
  if (!uid || !frame || frame.classList.contains('celebrate')) return;
  const st = app.result.stats;
  const now = { char: st.charLevel, ...Object.fromEntries(STATS.map(s => [s, st[s].tracked ? st[s].level : 1])) };
  const seen = read(uid) || { char: 1, ...Object.fromEntries(STATS.map(s => [s, 1])) };
  const ups = STATS.filter(s => st[s].tracked && now[s] > (seen[s] ?? 1));
  const charUp = now.char > (seen.char ?? 1);
  write(uid, now); // also lowers after decay, so the climb back celebrates again
  if (!ups.length && !charUp) return;
  const skills = ups.filter(s => SKILLS[s] && RANK_LEVELS.some(x => (seen[s] ?? 1) < x && now[s] >= x)).map(s => `${SKILLS[s].name} rank ${skillRank(now[s])}`);
  show(frame, ups.map(s => ({ s, level: now[s] })), charUp ? now.char : 0, skills);
}

function show(frame, ups, charLevel, skills) {
  const msg = document.createElement('div');
  msg.className = 'lvmsg';
  msg.setAttribute('role', 'status');
  msg.innerHTML = `<small>Level up</small>
    ${charLevel ? `<b class="lvmsg-char">Level ${charLevel}</b>` : ''}
    <div class="lvchips">${ups.map(u => `<span style="--sc:var(--${u.s})">${esc(STAT_NAME[u.s])} <b class="tnum">${u.level}</b></span>`).join('')}</div>
    ${skills.length ? `<em>${esc(skills.join(', '))}</em>` : ''}`;
  frame.append(msg);
  frame.classList.add('celebrate');
  try { Stage.cheer(); setTimeout(() => { try { Stage.cheer(); } catch { /* */ } }, 700); } catch { /* no 3D */ }
  const end = () => { if (!msg.isConnected) return; frame.classList.remove('celebrate'); msg.remove(); if (charLevel) flashBar(frame); };
  frame.addEventListener('click', end, { once: true });
  setTimeout(end, SHOW_MS);
}

// After a character level-up the pane bar shows full, flashes, then empties to the new level's progress.
function flashBar(frame) {
  const bar = frame.querySelector('.xpbar.wk'), fill = bar?.querySelector('i');
  if (!fill) return;
  const target = fill.style.width;
  fill.style.transition = 'none'; fill.style.width = '100%';
  bar.classList.add('flash');
  setTimeout(() => { fill.style.transition = ''; fill.style.width = target; }, 650);
  setTimeout(() => bar.classList.remove('flash'), 1300);
}
