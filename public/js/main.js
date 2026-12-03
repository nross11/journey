// Journey app shell: boot, sign-in, navigation and shared app state.
import { store, load, persist, sync, api, lastUser, setLastUser, onChange, isGuest, setGame } from './store.js';
import { watchForUpdates } from './update.js';
import { checkLevelUps } from './levelup.js';
import { compute, trackedHabits, projectedStats } from './rules.js';
import { todayStr, diffDays, weekStart } from './dates.js';
import { SLOTS, tuneBoss, tuneMini } from './combat.js';
import { esc, icon, toast } from './ui.js';
import * as Stage from './voxel.js';
import * as Today from './today.js';
import * as BattleView from './battleview.js';
import * as Journal from './journal.js';
import * as HeroView from './heroview.js';
import * as SettingsView from './settingsview.js';
import * as Onboarding from './onboarding.js';
import * as Battle from './battle.js';
import * as Push from './push.js';

const root = document.getElementById('app');
const VIEWS = { today: Today, battle: BattleView, journal: Journal, hero: HeroView, settings: SettingsView };
const NAV = [['journal', 'Journal'], ['today', 'Quests'], ['battle', 'Battle'], ['hero', 'Hero'], ['settings', 'Settings']];

export const app = {
  config: { googleClientId: '', devLogin: false, vapidPublicKey: '' },
  view: 'today',
  day: todayStr(),
  result: null,
  battle: null,
  today: () => todayStr(),
  recompute() { app.result = compute(store.settings, store.logs, todayStr()); return app.result; },
  go(view) { app.view = view; window.scrollTo(0, 0); app.render(); },
  look: () => Stage.lookFromSeed(store.settings.look?.seed || 1),
  gear() {
    const g = {};
    for (const s of SLOTS) { const it = store.game.inventory.find(i => i.id === store.game.equipped[s]); if (it) g[s] = it.model; }
    return g;
  },
  render,
  startBattle(opts) { Battle.open(app, opts); },
};
window.journey = app; // handy for debugging in the console

let rendering = false;
function render() {
  if (rendering) { queueMicrotask(render); return; } // e.g. an input's change event firing while the page is replaced
  rendering = true;
  try { draw(); } finally { rendering = false; }
}

function draw() {
  if (app.battle) return; // the battle screen owns the page while open
  if (!store.settings.onboarded) { Onboarding.render(app, root); return; }
  // Day can't go past today; if the app stayed open past midnight, follow along.
  const t = todayStr();
  if (diffDays(app.day, t) > 0) app.day = t;
  app.recompute();
  // A new boss is set once, from your stats plus one on-track week, and then stays fixed until you beat it.
  const g = store.game;
  if (g.tutorialDone && !g.boss.s) setGame({ ...g, boss: { ...g.boss, s: tuneBoss(projectedStats(store.settings, app.result, t), g), setDay: t } });
  // The week's mini boss is set once (normally Monday) from your stats plus on-pace growth through Wednesday.
  const g2 = store.game, ws = weekStart(t);
  if (g2.tutorialDone && g2.mini?.week !== ws) {
    const toThu = Math.max(0, 3 - diffDays(t, ws)) / 7; // weeks of play left before Thursday
    setGame({ ...g2, mini: { week: ws, s: tuneMini(projectedStats(store.settings, app.result, t, toThu), g2), setDay: t, beaten: false } });
  }
  const V = VIEWS[app.view] || Today;
  if (V !== HeroView) HeroView.closePicker();
  root.innerHTML = `<main class="screen" id="screen">${V.html(app)}</main>${navHtml()}`;
  V.bind?.(app, root.querySelector('#screen'));
  // Level-ups get their moment on the Quests tab, after the XP bars have animated.
  if (V === Today) setTimeout(() => { if (app.view === 'today' && !app.battle) checkLevelUps(app, store.user?.id); }, 900);
  root.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => app.go(b.dataset.nav));
}

function navHtml() {
  return `<nav class="nav"><div class="nav-inner">${NAV.map(([id, label]) =>
    `<button data-nav="${id}" ${app.view === id ? 'aria-current="page"' : ''}>${icon(id)}<span>${label}</span></button>`).join('')}</div></nav>`;
}

// ---------- sign-in ----------
function signInScreen(msg = '') {
  Stage.unmount();
  const c = app.config;
  root.innerHTML = `<div class="signin">
    <h1>Journey</h1>
    <p class="muted">Track real habits. Level up a hero.</p>
    ${msg ? `<p class="err">${esc(msg)}</p>` : ''}
    ${c.googleClientId ? '<div class="gbtn" id="gbtn"></div>' : '<p class="small faint">Google sign-in isn\'t set up on this server yet.</p>'}
    ${c.devLogin ? '<button class="btn" id="dev">Dev sign-in (this computer only)</button>' : ''}
    <button class="btn ghost" id="guest">Use without an account</button>
    <p class="small faint">Without an account, your data stays on this device only.</p>
  </div>`;
  root.querySelector('#guest').onclick = () => enter({ id: 'guest', name: 'Guest' });
  root.querySelector('#dev')?.addEventListener('click', async () => {
    try { const r = await api('/api/auth/dev', { body: { email: 'nick@example.com' } }); enter(r.user); } catch (e) { signInScreen('Dev sign-in failed: ' + e.message); }
  });
  if (c.googleClientId) loadGoogle();
}

function isStandalone() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }

function loadGoogle() {
  const go = () => {
    const g = window.google?.accounts?.id;
    if (!g) return;
    // Inside an iPhone home-screen app a popup can bounce out to Safari, so use the full-page redirect flow there.
    const redirect = isStandalone() || new URLSearchParams(location.search).get('signin') === 'redirect';
    g.initialize({
      client_id: app.config.googleClientId,
      auto_select: true, itp_support: true,
      ux_mode: redirect ? 'redirect' : 'popup',
      login_uri: redirect ? `${location.origin}/api/auth/google/redirect` : undefined,
      callback: redirect ? undefined : async resp => {
        try { const r = await api('/api/auth/google', { body: { credential: resp.credential } }); enter(r.user); }
        catch (e) { signInScreen(e.status === 403 ? 'This Google account is not on the invite list.' : 'Sign-in failed. Please try again.'); }
      },
    });
    const el = document.getElementById('gbtn');
    if (el) g.renderButton(el, { theme: 'filled_black', size: 'large', shape: 'pill', text: 'signin_with', width: 260 });
  };
  if (window.google?.accounts?.id) return go();
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = go;
  document.head.append(s);
}

async function enter(user) {
  load(user);
  root.innerHTML = '<div class="boot">Journey</div>';
  if (!isGuest()) await sync();
  app.day = todayStr();
  render();
  if (!isGuest()) Push.refresh(app);
}

// Start fresh: erase everything (the account on the server too) and go back to setup. You stay signed in.
export async function startFresh() {
  if (!isGuest()) {
    try { await api('/api/reset', { method: 'POST', body: {} }); }
    catch { toast('Couldn\'t reach the server. Try again when you\'re online.'); return; } // a local-only wipe would sync back
  }
  const keep = localStorage.getItem('journey:lastUser'); // stay signed in (or stay a guest)
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('journey:')) localStorage.removeItem(k); } catch { /* storage blocked */ }
  if (keep) try { localStorage.setItem('journey:lastUser', keep); } catch { /* */ }
  location.reload();
}

let signingOut = false; // a sync that 401s mid sign-out isn't an expired session
export async function signOut() {
  signingOut = true;
  setLastUser(null); // first, so other open tabs see it was deliberate
  try { if (!isGuest()) { await Push.unsubscribe(app); await api('/api/logout', { method: 'POST', body: {} }); } } catch { /* offline: local sign-out still works */ }
  location.reload();
}

// ---------- boot ----------
async function boot() {
  watchForUpdates();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  const qs = new URLSearchParams(location.search);
  if (qs.get('signin_error')) history.replaceState(null, '', '/');
  try { Object.assign(app.config, await api('/api/config')); } catch { /* offline or no server */ }
  const prev = lastUser();
  if (prev?.id === 'guest') return enter(prev);
  try {
    const me = await api('/api/me');
    if (prev && prev.id !== me.user.id) { /* different person on this device: their data lives under their own key */ }
    return enter(me.user);
  } catch (e) {
    if (!e.status && prev) { load(prev); store.syncState = 'offline'; app.recompute(); render(); return; } // offline: use the local copy
    signInScreen(qs.get('signin_error') ? 'Sign-in failed. Please try again.' : '');
  }
}

onChange(() => { if (store.user && !app.battle) { if (store.syncState === 'signedOut') { signInScreen(signingOut || !lastUser() ? '' : 'You were signed out. Please sign in again.'); } else render(); } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && store.user) { if (!isGuest()) sync(); render(); } });
window.addEventListener('online', () => { if (store.user && !isGuest()) sync(); });

export { trackedHabits, persist };
boot();
